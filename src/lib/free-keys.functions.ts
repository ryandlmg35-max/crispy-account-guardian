import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { pickClientIp, type FreeKeyClaimResult } from "./free-key-model";

const claimSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  deviceFingerprint: z.string().trim().min(8).max(2048),
  game: z.enum(["cs2", "r6", "bloodstrike", "valorant"]).default("cs2"),
  turnstileToken: z.string().trim().max(2048).default(""),
});

export const claimFreeLicenseKey = createServerFn({ method: "POST" })
  .inputValidator((input) => claimSchema.parse(input))
  .handler(async ({ data }): Promise<FreeKeyClaimResult> => {
    const [{ getRequest }, { claimFreeLicenseKeyForEmail }] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./free-keys.server"),
    ]);
    const request = getRequest();
    return claimFreeLicenseKeyForEmail({
      email: data.email,
      deviceFingerprint: data.deviceFingerprint,
      game: data.game,
      turnstileToken: data.turnstileToken,
      ip: pickClientIp(request.headers),
    });
  });
