import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { FreeKeyClaimResult } from "./free-key-model";

const claimSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export const claimFreeLicenseKey = createServerFn({ method: "POST" })
  .inputValidator((input) => claimSchema.parse(input))
  .handler(async ({ data }): Promise<FreeKeyClaimResult> => {
    const { claimFreeLicenseKeyForEmail } = await import("./free-keys.server");
    return claimFreeLicenseKeyForEmail(data.email);
  });
