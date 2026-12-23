import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  FREEZE_LIMIT,
  FREEZE_LEDGER_PREFIX,
  WEB_SESSION_HWID,
  WEB_SESSION_TTL_SECONDS,
  computeRedeemedExpiry,
  computeUnfrozenExpiry,
  canDownloadLauncher,
  deriveAccountStatus,
  freezeLedgerCode,
  type AccountActionResult,
  type AccountOverview,
  type AccountOverviewResult,
  type ClientLoginResult,
} from "@/lib/account-model";
import { issueAuthToken, passwordTag, verifyAuthToken } from "@/lib/auth-token.server";
import { isFreeKeyLedgerCode, keyDurationHours } from "@/lib/free-key-model";
import { consumeRateLimit } from "@/lib/rate-limit.server";
import {
  authProductForProduct,
  gameById,
  gameForProduct,
  gameFromKeyCode,
  isKeylessProduct,
  normalizeGameKey,
  productForGame,
} from "@/lib/games";
import { isAllAccessUsername, isRetiredLegacyUsername } from "@/lib/panel-access";
import { LIFETIME_DURATION_DAYS } from "@/lib/plans";
import { licenseKeysTable, type LicenseKeyRow } from "@/lib/license-keys.server";
import { hashPassword, verifyPassword } from "@/lib/password.server";

const KEY_COLUMNS = "id, code, duration_days, expires_at, used_at, used_by, revoked_at, created_at";
const LICENSE_COLUMNS =
  "id, username, username_normalized, password_hash, product, hwid, is_active, expires_at, last_login_at, last_version, login_count, created_at, updated_at";

type LicenseUserRow = {
  id: string;
  username: string;
  username_normalized: string;
  password_hash: string;
  product: string;
  hwid: string | null;
  is_active: boolean;
  expires_at: string | null;
  last_login_at: string | null;
  last_version: string | null;
  login_count: number;
  created_at: string;
  updated_at: string;
};

type QueryError = { code?: string; message?: string } | null;

async function loadLicenseById(
  licenseId: string,
): Promise<{ row: LicenseUserRow | null; error: QueryError }> {
  const { data, error } = await supabaseAdmin
    .from("license_users")
    .select(LICENSE_COLUMNS)
    .eq("id", licenseId)
    .maybeSingle();
  return { row: (data as LicenseUserRow | null) ?? null, error };
}

async function loadLicenseByUsername(
  username: string,
): Promise<{ row: LicenseUserRow | null; error: QueryError }> {
  const { data, error } = await supabaseAdmin
    .from("license_users")
    .select(LICENSE_COLUMNS)
    .eq("username_normalized", username.toLowerCase())
    .maybeSingle();
  return { row: (data as LicenseUserRow | null) ?? null, error };
}

function freezePattern(licenseId: string): string {
  return `${FREEZE_LEDGER_PREFIX}${licenseId}-%`;
}

async function getActiveFreezeRow(licenseId: string): Promise<LicenseKeyRow | null> {
  const { data, error } = await licenseKeysTable<LicenseKeyRow[]>()
    .select(KEY_COLUMNS)
    .ilike("code", freezePattern(licenseId))
    .is("revoked_at", null)
    .not("used_at", "is", null)
    .order("created_at", { ascending: false })
    .range(0, 0);
  if (error) throw new Error("ACCOUNT_UNAVAILABLE");
  return Array.isArray(data) ? (data[0] ?? null) : null;
}

async function countFreezeRows(licenseId: string): Promise<number> {
  const { count, error } = await licenseKeysTable<null>()
    .select("id", { count: "exact", head: true })
    .ilike("code", freezePattern(licenseId));
  if (error) throw new Error("ACCOUNT_UNAVAILABLE");
  return count ?? 0;
}

export async function isLicenseFrozen(licenseId: string): Promise<boolean> {
  return (await getActiveFreezeRow(licenseId)) !== null;
}

export async function performClientLogin(
  usernameInput: string,
  password: string,
  clientIp?: string,
): Promise<ClientLoginResult> {
  const username = usernameInput.trim();
  if (!username || !password) {
    return { ok: false, message: "Informe usuário e senha." };
  }
  if (clientIp && clientIp !== "unknown") {
    const [byIp, byUser] = await Promise.all([
      consumeRateLimit("login-ip", clientIp, 20, 600),
      consumeRateLimit("login-user", username.toLowerCase(), 10, 600),
    ]);
    if (!byIp || !byUser) {
      return {
        ok: false,
        message: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.",
      };
    }
  }
  if (isRetiredLegacyUsername(username)) {
    return { ok: false, message: "Usuário ou senha inválidos." };
  }
  try {
    const { row: license, error } = await loadLicenseByUsername(username);
    if (error) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license || !(await verifyPassword(password, license.password_hash))) {
      return { ok: false, message: "Usuário ou senha inválidos." };
    }
    if (!license.is_active) {
      return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
    }
    const { token, expiresAt } = await issueAuthToken({
      licenseId: license.id,
      username: license.username,
      hwid: WEB_SESSION_HWID,
      passwordHash: license.password_hash,
      product: authProductForProduct(license.product),
      ttlSeconds: WEB_SESSION_TTL_SECONDS,
    });
    return { ok: true, token, expiresAt, username: license.username };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível." };
  }
}

type WebSession = {
  licenseId: string;
  username: string;
};

async function verifyWebSession(
  token: string,
): Promise<
  { ok: true; session: WebSession; license: LicenseUserRow } | { ok: false; message: string }
> {
  const payload = await verifyAuthToken(token);
  if (!payload || payload.hwid !== WEB_SESSION_HWID) {
    return { ok: false, message: "Sessão inválida. Entre novamente." };
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSeconds) {
    return { ok: false, message: "Sessão expirada. Entre novamente." };
  }
  try {
    const { row: license, error } = await loadLicenseById(payload.sub);
    if (error) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license || isRetiredLegacyUsername(license.username)) {
      return { ok: false, message: "Sessão inválida. Entre novamente." };
    }
    // Troca/reset de senha muda o hash e invalida imediatamente os tokens antigos.
    if (payload.phv !== passwordTag(license.password_hash)) {
      return { ok: false, message: "Sessão inválida. Entre novamente." };
    }
    // O token carrega o produto; uma conta nunca troca de jogo no meio da sessão.
    if (authProductForProduct(license.product) !== payload.prd) {
      return { ok: false, message: "Sessão inválida. Entre novamente." };
    }
    if (!license.is_active) {
      return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
    }
    return {
      ok: true,
      session: { licenseId: license.id, username: license.username },
      license,
    };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível." };
  }
}

export type WebSessionLicense = {
  licenseId: string;
  username: string;
  product: string;
  isActive: boolean;
  expiresAt: string | null;
};

export async function resolveWebSessionLicense(
  token: string,
): Promise<
  | { ok: true; license: WebSessionLicense }
  | { ok: false; message: string; sessionExpired?: boolean }
> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  return {
    ok: true,
    license: {
      licenseId: verified.license.id,
      username: verified.license.username,
      product: verified.license.product,
      isActive: verified.license.is_active,
      expiresAt: verified.license.expires_at,
    },
  };
}

async function buildOverview(license: LicenseUserRow): Promise<AccountOverview> {
  const [freezeCount, activeFreeze] = await Promise.all([
    countFreezeRows(license.id),
    getActiveFreezeRow(license.id),
  ]);
  const now = new Date();
  const isFrozen = activeFreeze !== null;
  const status = deriveAccountStatus(
    { is_active: license.is_active, expires_at: license.expires_at, frozen: isFrozen },
    now,
  );
  const allGames = isAllAccessUsername(license.username);
  return {
    username: license.username,
    product: license.product,
    allGames,
    hasKey: canDownloadLauncher(license, allGames, now),
    status,
    isActive: license.is_active,
    isFrozen,
    isExpired: Boolean(license.expires_at && Date.parse(license.expires_at) <= now.getTime()),
    frozenSince: activeFreeze ? (activeFreeze.used_at ?? activeFreeze.created_at) : null,
    freezeCount,
    freezeLimit: FREEZE_LIMIT,
    remainingFreezes: Math.max(0, FREEZE_LIMIT - freezeCount),
    expiresAt: license.expires_at,
    hwid: license.hwid,
    lastLoginAt: license.last_login_at,
    lastVersion: license.last_version,
    loginCount: license.login_count,
    createdAt: license.created_at,
    serverNow: now.toISOString(),
  };
}

export async function getAccountOverviewByToken(token: string): Promise<AccountOverviewResult> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  try {
    const { row: license, error } = await loadLicenseById(verified.session.licenseId);
    if (error) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license)
      return { ok: false, message: "Sessão inválida. Entre novamente.", sessionExpired: true };
    const account = await buildOverview(license);
    return { ok: true, account };
  } catch {
    return { ok: false, message: "Não foi possível carregar sua conta agora. Tente novamente." };
  }
}

export async function changeAccountPasswordByToken(
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<AccountActionResult> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  if (newPassword.length < 6 || newPassword.length > 256) {
    return { ok: false, message: "A nova senha deve ter entre 6 e 256 caracteres." };
  }
  if (currentPassword === newPassword) {
    return { ok: false, message: "A nova senha precisa ser diferente da senha atual." };
  }
  try {
    const { row: license, error } = await loadLicenseById(verified.session.licenseId);
    if (error) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license)
      return { ok: false, message: "Sessão inválida. Entre novamente.", sessionExpired: true };
    if (!(await verifyPassword(currentPassword, license.password_hash))) {
      return { ok: false, message: "Senha atual incorreta." };
    }
    const passwordHash = await hashPassword(newPassword);
    const { error: updateError } = await supabaseAdmin
      .from("license_users")
      .update({ password_hash: passwordHash, updated_at: new Date().toISOString() })
      .eq("id", license.id);
    if (updateError)
      return { ok: false, message: "Não foi possível alterar a senha. Tente novamente." };
    const { token: nextToken, expiresAt: nextExpiresAt } = await issueAuthToken({
      licenseId: license.id,
      username: license.username,
      hwid: WEB_SESSION_HWID,
      passwordHash,
      product: authProductForProduct(license.product),
      ttlSeconds: WEB_SESSION_TTL_SECONDS,
    });
    return {
      ok: true,
      message: "Senha alterada com sucesso.",
      token: nextToken,
      expiresAt: nextExpiresAt,
    };
  } catch {
    return { ok: false, message: "Não foi possível alterar a senha. Tente novamente." };
  }
}

export async function redeemAccountKeyByToken(
  token: string,
  rawKey: string,
): Promise<AccountActionResult> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  const allowed = await consumeRateLimit("redeem", verified.session.licenseId, 15, 600);
  if (!allowed) {
    return {
      ok: false,
      message: "Muitas tentativas de resgate. Aguarde alguns minutos e tente novamente.",
    };
  }
  const normalizedKey = normalizeGameKey(rawKey.trim());
  const keyGame = gameFromKeyCode(normalizedKey);
  if (!/^(CRISPY|R6|R6H|BS|BSH|VAL|VALH)-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedKey)) {
    return {
      ok: false,
      message:
        "Informe uma key válida nos formatos CRISPY-XXXX-XXXX-XXXX, R6-XXXX-XXXX-XXXX, BS-XXXX-XXXX-XXXX ou VAL-XXXX-XXXX-XXXX.",
    };
  }
  try {
    const keyResult = await licenseKeysTable<LicenseKeyRow>()
      .select(KEY_COLUMNS)
      .eq("code", normalizedKey)
      .maybeSingle();
    if (keyResult.error) return { ok: false, message: "Serviço temporariamente indisponível." };
    const licenseKey = keyResult.data;
    if (
      !licenseKey ||
      licenseKey.code.startsWith(FREEZE_LEDGER_PREFIX) ||
      isFreeKeyLedgerCode(licenseKey.code)
    ) {
      return { ok: false, message: "Key inválida ou não encontrada." };
    }
    if (licenseKey.revoked_at) return { ok: false, message: "Esta key foi revogada." };
    if (licenseKey.used_at) return { ok: false, message: "Esta key já foi utilizada." };
    const now = new Date();
    if (licenseKey.expires_at && Date.parse(licenseKey.expires_at) <= now.getTime()) {
      return { ok: false, message: "Esta key expirou." };
    }

    const { row: license, error: licenseError } = await loadLicenseById(verified.session.licenseId);
    if (licenseError) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license)
      return { ok: false, message: "Sessão inválida. Entre novamente.", sessionExpired: true };
    if (!license.is_active) {
      return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
    }
    const keyless = isKeylessProduct(license.product);
    const licenseGame = gameForProduct(license.product);
    if (!keyless && licenseGame && licenseGame.id !== keyGame) {
      const keyGameDef = gameById(keyGame);
      return {
        ok: false,
        message: `Esta key é de ${keyGameDef?.shortName ?? keyGame.toUpperCase()}. Sua conta é de ${licenseGame.shortName} e só aceita keys ${licenseGame.keyPrefix}. Crie uma conta ${keyGameDef?.shortName ?? keyGame.toUpperCase()} com esta key.`,
      };
    }
    if (!keyless && !license.expires_at) {
      return { ok: false, message: "Sua licença é vitalícia e não precisa de renovação." };
    }

    const nowIso = now.toISOString();
    const isLifetimeKey = licenseKey.duration_days >= LIFETIME_DURATION_DAYS;
    const durationHours = keyDurationHours(licenseKey.code, licenseKey.duration_days);
    // Conta sem key começa a contar do zero; conta com key soma ao prazo atual.
    const baseExpiresAt = keyless ? nowIso : license.expires_at;
    const newExpiresAt = isLifetimeKey
      ? null
      : computeRedeemedExpiry(baseExpiresAt ?? nowIso, durationHours / 24, now);
    if (!isLifetimeKey && !newExpiresAt) {
      return { ok: false, message: "Não foi possível calcular a nova validade." };
    }

    const { data: claimed, error: claimError } = await licenseKeysTable<{ id: string }>()
      .update({ used_at: nowIso, used_by: license.id })
      .eq("id", licenseKey.id)
      .is("used_at", null)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    if (claimError) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!claimed) return { ok: false, message: "Esta key já foi utilizada." };

    const { error: updateError } = await supabaseAdmin
      .from("license_users")
      .update({
        expires_at: newExpiresAt,
        updated_at: nowIso,
        ...(keyless ? { product: productForGame(keyGame) } : {}),
      })
      .eq("id", license.id);
    if (updateError) {
      await licenseKeysTable<{ id: string }>()
        .update({ used_at: null, used_by: null })
        .eq("id", licenseKey.id);
      return { ok: false, message: "Não foi possível aplicar a key. Tente novamente." };
    }

    let nextToken: string | undefined;
    let nextTokenExpiresAt: number | undefined;
    if (keyless) {
      // A conta sem key passa a ter o produto do jogo da key; o token antigo carrega
      // outro produto e seria invalidado, então já emitimos uma sessão nova.
      const issued = await issueAuthToken({
        licenseId: license.id,
        username: license.username,
        hwid: WEB_SESSION_HWID,
        passwordHash: license.password_hash,
        product: authProductForProduct(productForGame(keyGame)),
        ttlSeconds: WEB_SESSION_TTL_SECONDS,
      });
      nextToken = issued.token;
      nextTokenExpiresAt = issued.expiresAt;
    }

    const addedLabel =
      !isLifetimeKey && durationHours < 24
        ? `${durationHours} ${durationHours === 1 ? "hora adicionada" : "horas adicionadas"}`
        : `${licenseKey.duration_days} ${licenseKey.duration_days === 1 ? "dia adicionado" : "dias adicionados"}`;
    return {
      ok: true,
      message: isLifetimeKey
        ? "Key vitalícia resgatada! Sua licença não expira mais."
        : `Key resgatada! ${addedLabel} à sua licença.`,
      newExpiresAt,
      ...(nextToken !== undefined && nextTokenExpiresAt !== undefined
        ? { token: nextToken, expiresAt: nextTokenExpiresAt }
        : {}),
    };
  } catch {
    return { ok: false, message: "Não foi possível resgatar a key. Tente novamente." };
  }
}

export async function freezeAccountByToken(token: string): Promise<AccountActionResult> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { row: license, error: licenseError } = await loadLicenseById(
        verified.session.licenseId,
      );
      if (licenseError) return { ok: false, message: "Serviço temporariamente indisponível." };
      if (!license)
        return { ok: false, message: "Sessão inválida. Entre novamente.", sessionExpired: true };
      if (!license.is_active) {
        return { ok: false, message: "Conta desativada. Entre em contato com o suporte." };
      }
      const now = new Date();
      const [freezeCount, activeFreeze] = await Promise.all([
        countFreezeRows(license.id),
        getActiveFreezeRow(license.id),
      ]);
      if (activeFreeze) {
        return { ok: false, message: "Sua licença já está congelada." };
      }
      if (freezeCount >= FREEZE_LIMIT) {
        return {
          ok: false,
          message: `Você já usou os ${FREEZE_LIMIT} congelamentos permitidos para esta licença.`,
        };
      }
      if (!license.expires_at) {
        return { ok: false, message: "Sua licença não tem prazo de expiração para congelar." };
      }
      if (Date.parse(license.expires_at) <= now.getTime()) {
        return {
          ok: false,
          message: "Sua licença está expirada. Resgate uma key antes de congelar.",
        };
      }

      const nowIso = now.toISOString();
      const code = freezeLedgerCode(license.id, freezeCount + 1);
      const { error: insertError } = await licenseKeysTable<{ id: string }>()
        .insert({
          code,
          duration_days: 1,
          expires_at: null,
          used_at: nowIso,
          used_by: license.id,
          revoked_at: null,
        })
        .select("id")
        .single();
      if (insertError) {
        if (insertError.code === "23505") continue;
        return { ok: false, message: "Não foi possível congelar a licença. Tente novamente." };
      }

      const { error: updateError } = await supabaseAdmin
        .from("license_users")
        .update({ updated_at: nowIso })
        .eq("id", license.id);
      if (updateError) {
        await licenseKeysTable<{ id: string }>().delete().eq("code", code);
        return { ok: false, message: "Não foi possível congelar a licença. Tente novamente." };
      }

      return {
        ok: true,
        message:
          "Licença congelada. O tempo restante fica pausado e não é descontado até você descongelar.",
      };
    }
    return { ok: false, message: "Não foi possível congelar a licença agora. Tente novamente." };
  } catch {
    return { ok: false, message: "Não foi possível congelar a licença. Tente novamente." };
  }
}

export async function unfreezeAccountByToken(token: string): Promise<AccountActionResult> {
  const verified = await verifyWebSession(token);
  if (!verified.ok) return { ok: false, message: verified.message, sessionExpired: true };
  try {
    const { row: license, error: licenseError } = await loadLicenseById(verified.session.licenseId);
    if (licenseError) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!license)
      return { ok: false, message: "Sessão inválida. Entre novamente.", sessionExpired: true };
    const activeFreeze = await getActiveFreezeRow(license.id);
    if (!activeFreeze) {
      return { ok: false, message: "Sua licença não está congelada." };
    }
    const now = new Date();
    const nowIso = now.toISOString();
    const newExpiresAt = computeUnfrozenExpiry(
      license.expires_at,
      activeFreeze.used_at ?? activeFreeze.created_at,
      now,
    );

    const { data: revoked, error: revokeError } = await licenseKeysTable<{ id: string }>()
      .update({ revoked_at: nowIso })
      .eq("id", activeFreeze.id)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();
    if (revokeError) return { ok: false, message: "Serviço temporariamente indisponível." };
    if (!revoked) return { ok: false, message: "Sua licença não está congelada." };

    const { error: updateError } = await supabaseAdmin
      .from("license_users")
      .update({ expires_at: newExpiresAt, updated_at: nowIso })
      .eq("id", license.id);
    if (updateError) {
      await licenseKeysTable<{ id: string }>()
        .update({ revoked_at: null })
        .eq("id", activeFreeze.id);
      return { ok: false, message: "Não foi possível descongelar a licença. Tente novamente." };
    }

    return {
      ok: true,
      message: "Licença descongelada. O tempo que passou congelada foi devolvido ao seu prazo.",
      newExpiresAt,
    };
  } catch {
    return { ok: false, message: "Não foi possível descongelar a licença. Tente novamente." };
  }
}
