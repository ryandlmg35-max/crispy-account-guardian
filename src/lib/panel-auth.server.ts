import { z } from "zod";

import { authProductForProduct, type AuthProduct } from "@/lib/games";
import { buildLauncherManifest, type LauncherManifest } from "@/lib/launcher-ticket.server";

/** `hwid` fixo do app CrispyR6.exe (não vincula o HWID do cheat CS2 nem a sessão web). */
export const PANEL_CLIENT_HWID = "panel-client";

export const panelLoginSchema = z
  .object({
    username: z.string().trim().min(1).max(64),
    password: z.string().min(1).max(256),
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
    }
  | { ok: false; message: string; status: number };

export async function performPanelLogin(
  input: z.infer<typeof panelLoginSchema>,
): Promise<PanelLoginResult> {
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
        message: "Licença congelada. Descongele no site para voltar a usar o Crispy.",
        status: 200,
      };
    }

    const product = authProductForProduct(license.product);
    const { token, expiresAt } = await issueAuthToken({
      licenseId: license.id,
      username: license.username,
      hwid: PANEL_CLIENT_HWID,
      product,
    });
    return {
      ok: true,
      token,
      sessionExpiresAt: expiresAt,
      user: license.username,
      product,
      licenseExpiresAt: license.expires_at ?? null,
    };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}

export type PanelManifestResult =
  | {
      ok: true;
      user: string;
      product: "r6";
      expiresAt: string | null;
      manifest: LauncherManifest;
    }
  | { ok: false; message: string; status: number };

export async function resolvePanelManifest(
  token: string,
  requestUrl: string,
): Promise<PanelManifestResult> {
  const { verifyAuthToken } = await import("@/lib/auth-token.server");
  const payload = await verifyAuthToken(token);
  if (!payload || payload.hwid !== PANEL_CLIENT_HWID || payload.prd !== "r6") {
    return { ok: false, message: "Sessão inválida. Entre novamente.", status: 401 };
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isLicenseFrozen } = await import("@/lib/account.server");
    const { data: license, error } = await supabaseAdmin
      .from("license_users")
      .select("id, username, product, is_active, expires_at")
      .eq("id", payload.sub)
      .maybeSingle();
    if (error) {
      return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
    }
    if (!license) {
      return { ok: false, message: "Sessão inválida. Entre novamente.", status: 401 };
    }
    const licenseProduct = authProductForProduct(license.product);
    if (licenseProduct !== "r6") {
      return {
        ok: false,
        message: "Esta conta é de CS2. O Crispy R6 precisa de uma conta criada com uma key R6.",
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

    const manifest = buildLauncherManifest(requestUrl);
    return {
      ok: true,
      user: license.username,
      product: "r6",
      expiresAt: license.expires_at ?? null,
      manifest,
    };
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível.", status: 503 };
  }
}
