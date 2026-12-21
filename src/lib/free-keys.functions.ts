import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { pickClientIp, type FreeKeyClaimResult } from "./free-key-model";

const claimSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  deviceId: z
    .string()
    .trim()
    .min(8)
    .max(128)
    .regex(/^[A-Za-z0-9_.:-]+$/),
  deviceFingerprint: z.string().trim().min(1).max(512),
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
      deviceId: data.deviceId,
      deviceFingerprint: data.deviceFingerprint,
      turnstileToken: data.turnstileToken,
      ip: pickClientIp(request.headers),
    });
  });
