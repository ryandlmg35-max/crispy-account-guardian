import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type {
  AccountActionResult,
  AccountOverviewResult,
  ClientLoginResult,
  LauncherDownloadResult,
} from "@/lib/account-model";
import { requireSupabaseAdmin } from "@/lib/auth-middleware";

const clientLoginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
});

const accountTokenSchema = z.object({
  token: z.string().min(16).max(4096),
});

const changePasswordSchema = z.object({
  token: z.string().min(16).max(4096),
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(6).max(256),
});

const redeemKeySchema = z.object({
  token: z.string().min(16).max(4096),
  key: z.string().trim().min(3).max(64),
});

export const clientLogin = createServerFn({ method: "POST" })
  .inputValidator((input) => clientLoginSchema.parse(input))
  .handler(async ({ data }): Promise<ClientLoginResult> => {
    const [{ getRequest }, { pickClientIp }, { performClientLogin }] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("@/lib/free-key-model"),
      import("@/lib/account.server"),
    ]);
    return performClientLogin(data.username, data.password, pickClientIp(getRequest().headers));
  });

export const getAccountOverview = createServerFn({ method: "POST" })
  .inputValidator((input) => accountTokenSchema.parse(input))
  .handler(async ({ data }): Promise<AccountOverviewResult> => {
    const { getAccountOverviewByToken } = await import("@/lib/account.server");
    return getAccountOverviewByToken(data.token);
  });

export const requestLauncherDownload = createServerFn({ method: "POST" })
  .inputValidator((input) => accountTokenSchema.parse(input))
  .handler(async ({ data }): Promise<LauncherDownloadResult> => {
    const [{ resolveWebSessionLicense }, { signedDownloadUrl }, { getRequest }] = await Promise.all(
      [
        import("@/lib/account.server"),
        import("@/lib/download-gate.server"),
        import("@tanstack/react-start/server"),
      ],
    );
    const session = await resolveWebSessionLicense(data.token);
    if (!session.ok) {
      return {
        ok: false,
        message: session.message,
        ...(session.sessionExpired ? { sessionExpired: true } : {}),
      };
    }
    const [{ isAllAccessUsername }, { canDownloadLauncher }] = await Promise.all([
      import("@/lib/panel-access"),
      import("@/lib/account-model"),
    ]);
    const allowed = canDownloadLauncher(
      {
        product: session.license.product,
        is_active: session.license.isActive,
        expires_at: session.license.expiresAt,
      },
      isAllAccessUsername(session.license.username),
      new Date(),
    );
    if (!allowed) {
      return {
        ok: false,
        message:
          "Baixe o CrispyLauncher.exe apenas com uma key ativa. Resgate uma key grátis ou paga na aba Resgatar key.",
      };
    }
    const url = signedDownloadUrl(
      "/downloads/CrispyLauncher.exe",
      new URL(getRequest().url).origin,
    );
    if (!url) return { ok: false, message: "Download temporariamente indisponível." };
    return { ok: true, url };
  });

export const requestAdminLauncherDownload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => z.object({}).parse(input))
  .handler(async (): Promise<LauncherDownloadResult> => {
    const [{ signedDownloadUrl }, { getRequest }] = await Promise.all([
      import("@/lib/download-gate.server"),
      import("@tanstack/react-start/server"),
    ]);
    const url = signedDownloadUrl(
      "/downloads/CrispyLauncher.exe",
      new URL(getRequest().url).origin,
    );
    if (!url) return { ok: false, message: "Download temporariamente indisponível." };
    return { ok: true, url };
  });

export const changeAccountPassword = createServerFn({ method: "POST" })
  .inputValidator((input) => changePasswordSchema.parse(input))
  .handler(async ({ data }): Promise<AccountActionResult> => {
    const { changeAccountPasswordByToken } = await import("@/lib/account.server");
    return changeAccountPasswordByToken(data.token, data.currentPassword, data.newPassword);
  });

export const redeemAccountKey = createServerFn({ method: "POST" })
  .inputValidator((input) => redeemKeySchema.parse(input))
  .handler(async ({ data }): Promise<AccountActionResult> => {
    const { redeemAccountKeyByToken } = await import("@/lib/account.server");
    return redeemAccountKeyByToken(data.token, data.key);
  });

export const freezeAccount = createServerFn({ method: "POST" })
  .inputValidator((input) => accountTokenSchema.parse(input))
  .handler(async ({ data }): Promise<AccountActionResult> => {
    const { freezeAccountByToken } = await import("@/lib/account.server");
    return freezeAccountByToken(data.token);
  });

export const unfreezeAccount = createServerFn({ method: "POST" })
  .inputValidator((input) => accountTokenSchema.parse(input))
  .handler(async ({ data }): Promise<AccountActionResult> => {
    const { unfreezeAccountByToken } = await import("@/lib/account.server");
    return unfreezeAccountByToken(data.token);
  });
