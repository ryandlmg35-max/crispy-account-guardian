import { z } from "zod";

import {
  authProductForProduct,
  gameIdFromProduct,
  isKeylessProduct,
  productForPanelGame,
  type AuthProduct,
  type GameId,
} from "@/lib/games";
import { isAllAccessUsername, isRetiredLegacyUsername } from "@/lib/panel-access";
import { buildPanelManifestLive, type PanelManifest } from "@/lib/launcher-ticket.server";

const NO_KEY_MESSAGE =
  "Sua conta ainda não tem key ativa. Resgate uma key grátis ou paga no site para liberar o launcher.";

/** `hwid` fixo do launcher desktop (não vincula o HWID do cheat CS2 nem a sessão web). */
export const PANEL_CLIENT_HWID = "panel-client";

export const panelLoginSchema = z
  .object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(256),
    launcherVersion: z.string().trim().min(1).max(32).optional(),
  })
  .strict();

export const panelTokenSchema = z
  .object({
    token: z.string().min(16).max(4096),
    launcherVersion: z.string().trim().min(1).max(32).optional(),
  })
  .strict();

export const panelCheckSchema = panelTokenSchema
  .extend({
    game: z.string().trim().min(1).max(32),
  })
  .strict();

export const panelManifestSchema = panelTokenSchema
  .extend({
    game: z.string().trim().min(1).max(32).optional(),
  })
  .strict();

export const panelSessionSchema = panelTokenSchema
  .extend({
    hwid: z.string().trim().min(1).max(256),
  })
  .strict();

export type PanelLoginResult =
  | {
      ok: true;
      token: string;
      sessionExpiresAt: number;
      user: string;
      product: AuthProduct;
      licenseExpiresAt: string | null;
      unlockedGame: GameId | "all";
    }
  | { ok: false; message: string; status: number };

export type PanelAccountResult =
  | {
      ok: true;
      user: string;
      product: AuthProduct;
      licenseExpiresAt: string | null;
      unlockedGame: GameId | "all";
    }
  | { ok: false; message: string; status: number };

export type PanelCheckResult =
  | {
      ok: true;
      allowed: boolean;
      game: string;
      user: string;
      product: AuthProduct;
      licenseExpiresAt: string | null;
      message?: string;
    }
  | { ok: false; message: string; status: number };

export type PanelManifestResult =
  | {
      ok: true;
      user: string;
      product: "cs2" | "r6" | "bloodstrike" | "valorant" | "fortnite";
      expiresAt: string | null;
      manifest: PanelManifest;
    }
  | { ok: false; message: string; status: number };

export type PanelSessionResult =
  { ok: true; token: string; expiresAt: number } | { ok: false; message: string; status: number };

type PanelLicenseRow = {
  id: string;
  username: string;
  password_hash: string;
  hwid: string | null;
  product: string;
  is_active: boolean;
  expires_at: string | null;
};

async function resolvePanelToken(
  token: string,
): Promise<
  | { ok: true; license: PanelLicenseRow; product: AuthProduct }
  | { ok: false; message: string; status: number }
> {
  const { verifyAuthToken, passwordTag } = await import("@/lib/auth-token.server");
  const payload = await verifyAuthToken(token);
  if (!payload || payload.hwid !== PANEL_CLIENT_HWID) {
    return { ok: false, message: "Sessão inválida. Entre novamente.", status: 401 };
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isLicenseFrozen } = await import("@/lib/account.server");
    const { data: license, error } = await supabaseAdmin
      .from("license_users")
      .select("id, username, password_hash, hwid, product, is_active, expires_at")
      .eq("id", payload.sub)
      .maybeSingle();
    if (error) {
      return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
    }
    if (
      !license ||
      payload.phv !== passwordTag(license.password_hash) ||
      isRetiredLegacyUsername(license.username)
    ) {
      return { ok: false, message: "Sessão inválida. Entre novamente.", status: 401 };
    }
    if (isKeylessProduct(license.product) && !isAllAccessUsername(license.username)) {
      return { ok: false, message: NO_KEY_MESSAGE, status: 403 };
    }
    const product = authProductForProduct(license.product);
    if (product !== payload.prd) {
      return {
        ok: false,
        message: "O jogo da sessão não corresponde à licença desta conta.",
        status: 403,
      };
    }
    if (!license.is_active) {
      return {
        ok: false,
        message: "Conta desativada. Entre em contato com o suporte.",
        status: 403,
      };
    }
    if (license.expires_at && Date.parse(license.expires_at) <= Date.now()) {
      return {
        ok: false,
        message: "Licença expirada. Resgate uma key para continuar.",
        status: 403,
      };
    }
    if (await isLicenseFrozen(license.id)) {
      return { ok: false, message: "Licença congelada no painel.", status: 403 };
    }
    return { ok: true, license: license as PanelLicenseRow, product };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}

export async function performPanelLogin(
  input: z.infer<typeof panelLoginSchema>,
  clientIp?: string,
): Promise<PanelLoginResult> {
  const { consumeRateLimit } = await import("@/lib/rate-limit.server");
  const ipKey = clientIp && clientIp !== "unknown" ? clientIp : "";
  const [byIp, byUser] = await Promise.all([
    ipKey ? consumeRateLimit("panel-ip", ipKey, 20, 600) : Promise.resolve(true),
    consumeRateLimit("panel-user", input.username.toLowerCase(), 10, 600),
  ]);
  if (!byIp || !byUser) {
    return {
      ok: false,
      message: "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.",
      status: 429,
    };
  }
  if (isRetiredLegacyUsername(input.username)) {
    return { ok: false, message: "Usuário ou senha inválidos.", status: 200 };
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { verifyPassword } = await import("@/lib/password.server");
    const { isLicenseFrozen } = await import("@/lib/account.server");
    const { issueAuthToken } = await import("@/lib/auth-token.server");

    const { data: license, error } = await supabaseAdmin
      .from("license_users")
      .select("id, username, password_hash, product, is_active, expires_at")
      .eq("username_normalized", input.username.toLowerCase())
      .maybeSingle();
    if (error) {
      return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
    }
    if (!license || !(await verifyPassword(input.password, license.password_hash))) {
      return { ok: false, message: "Usuário ou senha inválidos.", status: 200 };
    }
    if (!license.is_active) {
      return {
        ok: false,
        message: "Conta desativada. Entre em contato com o suporte.",
        status: 200,
      };
    }
    if (isKeylessProduct(license.product) && !isAllAccessUsername(license.username)) {
      return { ok: false, message: NO_KEY_MESSAGE, status: 200 };
    }
    if (license.expires_at && Date.parse(license.expires_at) <= Date.now()) {
      return {
        ok: false,
        message: "Licença expirada. Resgate uma key para continuar.",
        status: 200,
      };
    }
    if (await isLicenseFrozen(license.id)) {
      return {
        ok: false,
        message: "Licença congelada. Descongele no site para voltar a usar o launcher.",
        status: 200,
      };
    }

    const product = authProductForProduct(license.product);
    const { token, expiresAt } = await issueAuthToken({
      licenseId: license.id,
      username: license.username,
      hwid: PANEL_CLIENT_HWID,
      passwordHash: license.password_hash,
      product,
    });
    return {
      ok: true,
      token,
      sessionExpiresAt: expiresAt,
      user: license.username,
      product,
      licenseExpiresAt: license.expires_at ?? null,
      unlockedGame: isAllAccessUsername(license.username)
        ? "all"
        : (gameIdFromProduct(product) ?? "cs2"),
    };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}

/** Revalida a sessão do launcher e devolve a conta logada (sem expor token). */
export async function resolvePanelAccount(token: string): Promise<PanelAccountResult> {
  const account = await resolvePanelToken(token);
  if (!account.ok) return account;
  return {
    ok: true,
    user: account.license.username,
    product: account.product,
    licenseExpiresAt: account.license.expires_at ?? null,
    unlockedGame: isAllAccessUsername(account.license.username)
      ? "all"
      : (gameIdFromProduct(account.product) ?? "cs2"),
  };
}

/** Verifica no banco se a conta logada tem key ativa para o jogo escolhido. */
export async function checkPanelGame(token: string, game: string): Promise<PanelCheckResult> {
  const account = await resolvePanelToken(token);
  if (!account.ok) return account;
  const required = productForPanelGame(game);
  const licenseExpiresAt = account.license.expires_at ?? null;
  if (isAllAccessUsername(account.license.username)) {
    return {
      ok: true,
      allowed: true,
      game,
      user: account.license.username,
      product: account.product,
      licenseExpiresAt,
    };
  }
  if (!required || required !== account.product) {
    return {
      ok: true,
      allowed: false,
      game,
      user: account.license.username,
      product: account.product,
      licenseExpiresAt,
      message: "Bloqueado: sua conta não tem key ativa para este jogo.",
    };
  }
  return {
    ok: true,
    allowed: true,
    game,
    user: account.license.username,
    product: account.product,
    licenseExpiresAt,
  };
}

export async function resolvePanelManifest(
  token: string,
  requestUrl: string,
  game?: string,
): Promise<PanelManifestResult> {
  const account = await resolvePanelToken(token);
  if (!account.ok) return account;
  const allAccess = isAllAccessUsername(account.license.username);
  let manifestProduct: AuthProduct | "fortnite" = account.product;
  if (allAccess) {
    const normalized = (game ?? "").trim().toLowerCase();
    if (normalized === "r6") {
      manifestProduct = "r6";
    } else if (normalized === "fortnite") {
      manifestProduct = "fortnite";
    } else if (normalized === "bloodstrike" || normalized === "bs") {
      manifestProduct = "bloodstrike";
    } else if (normalized === "valorant" || normalized === "val") {
      manifestProduct = "valorant";
    } else if (!normalized || normalized === "cs2") {
      manifestProduct = "crispy";
    } else {
      return {
        ok: false,
        message: "Este jogo ainda não tem injeção disponível.",
        status: 403,
      };
    }
  } else if (game !== undefined) {
    const required = productForPanelGame(game);
    if (!required || required !== account.product) {
      return {
        ok: false,
        message: "Bloqueado: sua conta não tem key ativa para este jogo.",
        status: 403,
      };
    }
  }
  const manifest = await buildPanelManifestLive(manifestProduct, requestUrl);
  return {
    ok: true,
    user: account.license.username,
    product: manifest.product,
    expiresAt: account.license.expires_at ?? null,
    manifest,
  };
}

/**
 * Emite o token assinado que o Crispy.exe usa para abrir direto no CS2, sem a tela de
 * login/key do executável externo. O token é vinculado ao HWID da máquina que o launcher
 * informa (MachineGuid) e só é liberado para contas CS2 ativas.
 */
export async function issuePanelCs2Session(
  token: string,
  hwid: string,
): Promise<PanelSessionResult> {
  const account = await resolvePanelToken(token);
  if (!account.ok) return account;
  if (account.product !== "crispy" && !isAllAccessUsername(account.license.username)) {
    return {
      ok: false,
      message: "Sua conta não é de CS2. O Crispy só inicia com uma key CS2.",
      status: 403,
    };
  }
  // HWID write-once: o primeiro login do launcher vincula a máquina; trocar de PC exige
  // reset no painel admin. Sessões da web e do launcher não compartilham HWID.
  const existingHwid = account.license.hwid;
  if (existingHwid && existingHwid !== hwid) {
    return {
      ok: false,
      message:
        "Este HWID não está vinculado à sua conta. Peça o reset do HWID no painel admin ou no suporte.",
      status: 403,
    };
  }
  // Conta de key grátis: um único PC pode usar o cheat (outra conta trial no mesmo HWID é
  // recusada). O bloqueio vem do HWID do launcher, não do fingerprint do navegador.
  {
    const { enforceTrialHwidSlot } = await import("@/lib/free-keys.server");
    const trialSlot = await enforceTrialHwidSlot(account.license.id, hwid);
    if (!trialSlot.ok) {
      return { ok: false, message: trialSlot.message, status: 403 };
    }
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { issueAuthToken } = await import("@/lib/auth-token.server");
    let updateQuery = supabaseAdmin
      .from("license_users")
      .update({
        hwid,
        last_login_at: new Date().toISOString(),
        last_version: "crispy-launcher",
      })
      .eq("id", account.license.id);
    if (!existingHwid) updateQuery = updateQuery.is("hwid", null);
    const { data: updated, error } = await updateQuery.select("hwid").maybeSingle();
    if (error) {
      return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
    }
    if (!updated || updated.hwid !== hwid) {
      return {
        ok: false,
        message: "HWID não autorizado. Solicite a liberação deste computador.",
        status: 403,
      };
    }
    const { token: sessionToken, expiresAt } = await issueAuthToken({
      licenseId: account.license.id,
      username: account.license.username,
      hwid,
      passwordHash: account.license.password_hash,
      product: "crispy",
    });
    return { ok: true, token: sessionToken, expiresAt };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}
