import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { PlanCheckoutResult, PurchaseStatusResult } from "./payments-model";

const checkoutSchema = z.object({
  planId: z.string().trim().min(1).max(40),
  email: z.string().trim().toLowerCase().email().max(254),
  token: z.string().min(16).max(4096),
});

const orderSchema = z.object({
  orderId: z.string().trim().min(1).max(64),
  token: z.string().min(16).max(4096).optional(),
});

export const getPlanCheckoutAvailability = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({}).parse(input ?? {}))
  .handler(async (): Promise<{ enabled: boolean }> => {
    const { paymentsConfigured } = await import("./mercadopago.server");
    return { enabled: paymentsConfigured() };
  });

export const createPlanCheckout = createServerFn({ method: "POST" })
  .inputValidator((input) => checkoutSchema.parse(input))
  .handler(async ({ data }): Promise<PlanCheckoutResult> => {
    const { resolveWebSessionLicense } = await import("./account.server");
    const session = await resolveWebSessionLicense(data.token);
    if (!session.ok) {
      return {
        ok: false,
        code: "auth_required",
        message: "Entre na sua conta Crispy para comprar. Sua key fica vinculada à conta.",
      };
    }
    const { startPlanCheckout } = await import("./mercadopago.server");
    return startPlanCheckout(data.planId, data.email, {
      username: session.license.username,
      product: session.license.product,
    });
  });

export const getPlanPurchaseStatus = createServerFn({ method: "POST" })
  .inputValidator((input) => orderSchema.parse(input))
  .handler(async ({ data }): Promise<PurchaseStatusResult> => {
    const { syncPlanPurchaseStatus } = await import("./mercadopago.server");
    return syncPlanPurchaseStatus(data.orderId, data.token);
  });
