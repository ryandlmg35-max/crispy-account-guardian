import { z } from "zod";

import { getLicenseAccessError } from "@/lib/crispy-login";
import { isRetiredLegacyUsername } from "@/lib/panel-access";

export const publicCorsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

export function publicJson(body: object, status = 200): Response {
  return Response.json(body, { status, headers: publicCorsHeaders });
}

export function hasValidPublicApiKey(request: Request): boolean {
  const acceptedKeys = new Set(
    [
      process.env["SUPABASE_PUBLISHABLE_KEY"],
      process.env["SUPABASE_ANON_KEY"],
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"],
    ].filter((key): key is string => Boolean(key)),
  );
  const apiKey = request.headers.get("apikey");
  const authorization = request.headers.get("Authorization");
  return Boolean(apiKey && acceptedKeys.has(apiKey) && authorization === `Bearer ${apiKey}`);
}

export const licenseLoginSchema = z
  .object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(256),
    hwid: z.string().trim().min(1).max(256),
    product: z.enum(["crispy", "r6", "bloodstrike", "valorant"]),
    version: z.string().trim().min(1).max(32),
  })
  .strict();

export type LicenseLoginInput = z.infer<typeof licenseLoginSchema>;

export type LicenseLoginOutcome =
  | {
      ok: true;
      licenseId: string;
      username: string;
      hwid: string;
      product: LicenseLoginInput["product"];
      passwordHash: string;
    }
  | { ok: false; message: string; status: number };

export async function performLicenseLogin(
  input: LicenseLoginInput,
  clientIp?: string,
): Promise<LicenseLoginOutcome> {
  const { consumeRateLimit } = await import("@/lib/rate-limit.server");
  const ipKey = clientIp && clientIp !== "unknown" ? clientIp : "";
  const [byIp, byUser] = await Promise.all([
    ipKey ? consumeRateLimit("auth-ip", ipKey, 20, 600) : Promise.resolve(true),
    consumeRateLimit("auth-user", input.username.toLowerCase(), 10, 600),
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { verifyPassword } = await import("@/lib/password.server");
  const admin = supabaseAdmin;
  const { data: license, error } = await admin
    .from("license_users")
    .select("id, username, password_hash, hwid, is_active, expires_at, login_count")
    .eq("product", input.product)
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

  let frozen = false;
  try {
    const { isLicenseFrozen } = await import("@/lib/account.server");
    frozen = await isLicenseFrozen(license.id);
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
  if (frozen) {
    return {
      ok: false,
      message: "Licença congelada. Descongele sua licença no site para voltar a usar o Crispy.",
      status: 200,
    };
  }

  const now = new Date();
  const accessError = getLicenseAccessError(license, input.hwid, now);
  if (accessError) return { ok: false, message: accessError, status: 200 };

  // Conta de key grátis: um único PC (HWID) pode usar o cheat.
  {
    const { enforceTrialHwidSlot } = await import("@/lib/free-keys.server");
    const trialSlot = await enforceTrialHwidSlot(license.id, input.hwid);
    if (!trialSlot.ok) return { ok: false, message: trialSlot.message, status: 200 };
  }

  let updateQuery = admin
    .from("license_users")
    .update({
      hwid: license.hwid ?? input.hwid,
      last_login_at: now.toISOString(),
      last_version: input.version,
      login_count: license.login_count + 1,
    })
    .eq("id", license.id);
  if (!license.hwid) updateQuery = updateQuery.is("hwid", null);

  const { data: updated, error: updateError } = await updateQuery.select("hwid").maybeSingle();
  if (updateError) {
    return { ok: false, message: "Não foi possível validar o login.", status: 503 };
  }
  if (!updated || updated.hwid !== input.hwid) {
    return {
      ok: false,
      message: "HWID não autorizado. Solicite a liberação deste computador.",
      status: 200,
    };
  }

  return {
    ok: true,
    licenseId: license.id,
    username: license.username,
    hwid: input.hwid,
    product: input.product,
    passwordHash: license.password_hash,
  };
}
