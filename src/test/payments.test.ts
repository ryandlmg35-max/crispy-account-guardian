import { afterEach, describe, expect, it, vi } from "vitest";

import {
  handleMercadoPagoWebhook,
  startPlanCheckout,
  syncPlanPurchaseStatus,
} from "@/lib/mercadopago.server";
import {
  buildMercadoPagoManifest,
  isApprovedPaymentForPlan,
  isValidPurchaseOrderId,
  mapMercadoPagoPaymentStatus,
  paidLicenseKeyForOrder,
  parseMercadoPagoSignature,
  signMercadoPagoManifest,
  verifyMercadoPagoSignature,
} from "@/lib/payments-model";
import { findCrispyPlan, findPlanById } from "@/lib/plans";

const ORDER_ID = "3f1c2a9e-8b7d-4c6e-9f10-1234567890ab";
const OTHER_ORDER_ID = "0f1c2a9e-8b7d-4c6e-9f10-1234567890ab";
const SECRET = "test-webhook-secret";

const licenseStore = vi.hoisted(() => new Map<string, { code: string; duration_days: number }>());

vi.mock("@/lib/license-keys.server", () => {
  type LicenseTableMock = {
    select: () => LicenseTableMock;
    eq: (column: string, value: unknown) => LicenseTableMock;
    insert: (values: Record<string, unknown>) => LicenseTableMock;
    maybeSingle: () => Promise<{ data: { code: string } | null; error: null }>;
    single: () => Promise<{
      data: { code: string } | null;
      error: { code: string; message: string } | null;
    }>;
  };
  const createTable = (): LicenseTableMock => {
    const filters: Record<string, unknown> = {};
    let inserted: Record<string, unknown> | null = null;
    const api: LicenseTableMock = {
      select: () => api,
      eq: (column, value) => {
        filters[column] = value;
        return api;
      },
      insert: (values) => {
        inserted = values;
        return api;
      },
      maybeSingle: async () => {
        const code = typeof filters["code"] === "string" ? filters["code"] : "";
        const row = licenseStore.get(code);
        return { data: row ? { code: row.code } : null, error: null };
      },
      single: async () => {
        const values = inserted;
        if (!values) {
          return { data: null, error: { code: "PGRST000", message: "sem insert" } };
        }
        const code = String(values["code"] ?? "");
        if (licenseStore.has(code)) {
          return { data: null, error: { code: "23505", message: "duplicado" } };
        }
        licenseStore.set(code, { code, duration_days: Number(values["duration_days"]) });
        return { data: { code }, error: null };
      },
    };
    return api;
  };
  return { licenseKeysTable: createTable };
});

const PAYMENT_ENV_KEYS = [
  "MERCADOPAGO_ACCESS_TOKEN",
  "MERCADOPAGO_WEBHOOK_SECRET",
  "PUBLIC_SITE_URL",
  "PAID_KEY_SECRET",
] as const;

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function approvedPayment(orderId: string, amount = 17.45) {
  return {
    id: 555,
    status: "approved",
    external_reference: orderId,
    transaction_amount: amount,
    currency_id: "BRL",
    metadata: { plan_id: "weekly", order_id: orderId },
    date_created: "2026-12-21T18:00:00.000-03:00",
  };
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function signedWebhookRequest(paymentId: string, secret = SECRET, bodyOverride?: object): Request {
  const ts = "1766340000";
  const requestId = "req-test-1";
  const manifest = buildMercadoPagoManifest(paymentId, requestId, ts);
  const signature = signMercadoPagoManifest(manifest, secret);
  return new Request("https://crispy.test/api/public/payments/mercadopago", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-signature": `ts=${ts},v1=${signature}`,
      "x-request-id": requestId,
    },
    body: JSON.stringify(bodyOverride ?? { type: "payment", data: { id: paymentId } }),
  });
}

afterEach(() => {
  for (const key of PAYMENT_ENV_KEYS) delete process.env[key];
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  licenseStore.clear();
});

describe("Crispy Pix checkout", () => {
  it("validates UUID order ids", () => {
    expect(isValidPurchaseOrderId(ORDER_ID)).toBe(true);
    expect(isValidPurchaseOrderId(ORDER_ID.toUpperCase())).toBe(true);
    expect(isValidPurchaseOrderId("not-a-uuid")).toBe(false);
    expect(isValidPurchaseOrderId("")).toBe(false);
  });

  it("derives a stable CRISPY key from the order id", () => {
    const key = paidLicenseKeyForOrder(ORDER_ID, SECRET);
    expect(key).toMatch(/^CRISPY-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(paidLicenseKeyForOrder(ORDER_ID.toUpperCase(), SECRET)).toBe(key);
    expect(paidLicenseKeyForOrder(OTHER_ORDER_ID, SECRET)).not.toBe(key);
    expect(paidLicenseKeyForOrder(ORDER_ID, "other-secret")).not.toBe(key);
    expect(() => paidLicenseKeyForOrder("bad", SECRET)).toThrow();
  });

  it("derives paid keys with the game prefix", () => {
    const cs2 = paidLicenseKeyForOrder(ORDER_ID, SECRET);
    const r6 = paidLicenseKeyForOrder(ORDER_ID, SECRET, "r6");
    const bloodstrike = paidLicenseKeyForOrder(ORDER_ID, SECRET, "bloodstrike");
    expect(r6).toMatch(/^R6-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(bloodstrike).toMatch(/^BS-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(new Set([cs2, r6, bloodstrike]).size).toBe(3);
    expect(paidLicenseKeyForOrder(ORDER_ID, SECRET, "r6")).toBe(r6);
  });

  it("maps Mercado Pago payment statuses", () => {
    expect(mapMercadoPagoPaymentStatus("approved")).toBe("approved");
    expect(mapMercadoPagoPaymentStatus("pending")).toBe("pending");
    expect(mapMercadoPagoPaymentStatus("in_process")).toBe("pending");
    expect(mapMercadoPagoPaymentStatus("rejected")).toBe("rejected");
    expect(mapMercadoPagoPaymentStatus("cancelled")).toBe("cancelled");
    expect(mapMercadoPagoPaymentStatus("refunded")).toBe("refunded");
    expect(mapMercadoPagoPaymentStatus("charged_back")).toBe("refunded");
  });

  it("only accepts approved payments with the exact plan amount", () => {
    const weekly = findCrispyPlan("weekly");
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: weekly.priceCents, planId: "weekly", currencyId: "BRL" },
        weekly,
      ),
    ).toBe(true);
    expect(
      isApprovedPaymentForPlan(
        { status: "pending", amountCents: weekly.priceCents, planId: "weekly", currencyId: "BRL" },
        weekly,
      ),
    ).toBe(false);
    expect(
      isApprovedPaymentForPlan(
        {
          status: "approved",
          amountCents: weekly.priceCents - 100,
          planId: "weekly",
          currencyId: "BRL",
        },
        weekly,
      ),
    ).toBe(false);
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: weekly.priceCents, planId: "daily", currencyId: "BRL" },
        weekly,
      ),
    ).toBe(false);
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: weekly.priceCents, planId: null, currencyId: "BRL" },
        weekly,
      ),
    ).toBe(false);
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: weekly.priceCents, planId: "weekly", currencyId: "USD" },
        weekly,
      ),
    ).toBe(false);
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: weekly.priceCents, planId: "weekly" },
        weekly,
      ),
    ).toBe(false);
  });

  it("verifies the Mercado Pago webhook signature", () => {
    const ts = "1730000000";
    const requestId = "req-123";
    const manifest = buildMercadoPagoManifest("123456789", requestId, ts);
    expect(manifest).toBe(`id:123456789;request-id:${requestId};ts:${ts};`);
    const signature = signMercadoPagoManifest(manifest, SECRET);
    const header = `ts=${ts},v1=${signature}`;
    expect(parseMercadoPagoSignature(header)).toEqual({ ts, v1: signature });
    expect(
      verifyMercadoPagoSignature({ header, requestId, dataId: "123456789", secret: SECRET }),
    ).toBe(true);
    expect(
      verifyMercadoPagoSignature({ header, requestId, dataId: "987654321", secret: SECRET }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({
        header,
        requestId: "req-999",
        dataId: "123456789",
        secret: SECRET,
      }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({ header, requestId, dataId: "123456789", secret: "wrong" }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({ header: null, requestId, dataId: "123456789", secret: SECRET }),
    ).toBe(false);
    expect(parseMercadoPagoSignature("ts=1")).toBeNull();
  });
});

function configurePaymentEnv(): void {
  process.env["MERCADOPAGO_ACCESS_TOKEN"] = "test-access-token";
  process.env["MERCADOPAGO_WEBHOOK_SECRET"] = "test-webhook-secret";
  process.env["PUBLIC_SITE_URL"] = "https://crispy.test";
  process.env["PAID_KEY_SECRET"] = "paid-key-secret";
  vi.stubGlobal("fetch", fetchMock);
}

describe("Crispy Pix server flow", () => {
  it("requires configuration before creating a checkout", async () => {
    vi.stubGlobal("fetch", fetchMock);
    const result = await startPlanCheckout("daily", "buyer@example.com", {
      username: "player",
      product: "crispy",
    });
    expect(result).toMatchObject({ ok: false, code: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses to create a Pix charge without an account", async () => {
    configurePaymentEnv();
    const result = await startPlanCheckout("daily", "buyer@example.com", {
      username: " ",
      product: "crispy",
    });
    expect(result).toMatchObject({ ok: false, code: "auth_required" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates a Pix charge with server-side price and webhook URL", async () => {
    configurePaymentEnv();
    let createdOrder = "";
    fetchMock.mockImplementation(async (input, init) => {
      const url = requestUrl(input);
      if (url === "https://api.mercadopago.com/v1/payments" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        expect(body["transaction_amount"]).toBe(17.45);
        expect(body["payment_method_id"]).toBe("pix");
        expect(String(body["description"])).toContain("Semanal");
        expect(body["external_reference"]).toEqual(expect.any(String));
        expect(body["notification_url"]).toBe(
          "https://crispy.test/api/public/payments/mercadopago",
        );
        expect((body["payer"] as { email: string }).email).toBe("buyer@example.com");
        expect((body["metadata"] as { plan_id: string }).plan_id).toBe("weekly");
        expect((body["metadata"] as { account_username: string }).account_username).toBe("player");
        createdOrder = String(body["external_reference"]);
        const headers = new Headers(init.headers);
        expect(headers.get("X-Idempotency-Key")).toBe(createdOrder);
        expect(headers.get("Authorization")).toBe("Bearer test-access-token");
        return jsonResponse({
          id: 555,
          status: "pending",
          external_reference: createdOrder,
          transaction_amount: 17.45,
          metadata: { plan_id: "weekly", order_id: createdOrder },
          point_of_interaction: {
            transaction_data: {
              qr_code: "PIX-COPIA-COLA",
              qr_code_base64: "AAAA",
              ticket_url: "https://mp.test/ticket",
            },
          },
          date_of_expiration: "2026-12-21T23:59:59.000-03:00",
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const result = await startPlanCheckout("weekly", "Buyer@Example.com", {
      username: "player",
      product: "crispy",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(isValidPurchaseOrderId(result.orderId)).toBe(true);
    expect(result.orderId).toBe(createdOrder);
    expect(result.amountCents).toBe(1745);
    expect(result.qrCode).toBe("PIX-COPIA-COLA");
    expect(result.qrCodeBase64).toBe("AAAA");
    expect(result.ticketUrl).toBe("https://mp.test/ticket");
    expect(result.expiresAt).toBe("2026-12-21T23:59:59.000-03:00");
  });

  it("creates a Pix charge for a game plan with its own price and metadata", async () => {
    configurePaymentEnv();
    let createdOrder = "";
    fetchMock.mockImplementation(async (input, init) => {
      const url = requestUrl(input);
      if (url === "https://api.mercadopago.com/v1/payments" && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        expect(body["transaction_amount"]).toBe(50);
        expect(String(body["description"])).toContain("Crispy BS");
        expect(String(body["description"])).toContain("Lifetime");
        expect((body["metadata"] as { plan_id: string }).plan_id).toBe("bs-lifetime");
        expect((body["metadata"] as { game_id: string }).game_id).toBe("bloodstrike");
        expect((body["metadata"] as { account_username: string }).account_username).toBe("player");
        createdOrder = String(body["external_reference"]);
        return jsonResponse({
          id: 777,
          status: "pending",
          external_reference: createdOrder,
          transaction_amount: 50,
          metadata: body["metadata"],
          point_of_interaction: {
            transaction_data: { qr_code: "PIX-BS", qr_code_base64: "BBBB", ticket_url: null },
          },
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const result = await startPlanCheckout("bs-lifetime", "buyer@example.com", {
      username: "player",
      product: "bloodstrike",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.planId).toBe("bs-lifetime");
    expect(result.amountCents).toBe(5000);
    expect(result.orderId).toBe(createdOrder);
    expect(result.qrCode).toBe("PIX-BS");
  });

  it("issues an R6 key for an approved Rainbow Six plan", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      if (url.startsWith("https://api.mercadopago.com/v1/payments/search")) {
        return jsonResponse({
          results: [
            {
              id: 888,
              status: "approved",
              external_reference: ORDER_ID,
              transaction_amount: 40,
              currency_id: "BRL",
              metadata: { plan_id: "r6-30d", order_id: ORDER_ID },
              date_created: "2026-12-23T10:00:00.000-03:00",
            },
          ],
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const result = await syncPlanPurchaseStatus(ORDER_ID);
    expect(result.ok).toBe(true);
    if (!result.ok || result.status !== "approved") {
      expect.unreachable();
      return;
    }
    expect(result.key).toBe(paidLicenseKeyForOrder(ORDER_ID, "paid-key-secret", "r6"));
    expect(result.key).toMatch(/^R6-/);
    expect(result.durationDays).toBe(30);
    expect(licenseStore.get(result.key)?.duration_days).toBe(30);
  });

  it("validates game plans in approved payments", () => {
    const lifetime = findPlanById("bs-lifetime");
    expect(lifetime).not.toBeNull();
    if (!lifetime) return;
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: 5000, planId: "bs-lifetime", currencyId: "BRL" },
        lifetime,
      ),
    ).toBe(true);
    expect(
      isApprovedPaymentForPlan(
        { status: "approved", amountCents: 2500, planId: "bs-lifetime", currencyId: "BRL" },
        lifetime,
      ),
    ).toBe(false);
  });

  it("returns pending Pix data without issuing a key before payment", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      if (url.startsWith("https://api.mercadopago.com/v1/payments/search")) {
        expect(new URL(url).searchParams.get("external_reference")).toBe(ORDER_ID);
        return jsonResponse({
          results: [
            {
              id: 555,
              status: "pending",
              external_reference: ORDER_ID,
              transaction_amount: 17.45,
              metadata: { plan_id: "weekly" },
              point_of_interaction: {
                transaction_data: {
                  qr_code: "PIX-PENDING",
                  qr_code_base64: null,
                  ticket_url: null,
                },
              },
            },
          ],
        });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const result = await syncPlanPurchaseStatus(ORDER_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe("pending");
    if (result.status === "pending") {
      expect(result.qrCode).toBe("PIX-PENDING");
      expect(result.planId).toBe("weekly");
      expect(result.amountCents).toBe(1745);
    }
    expect(licenseStore.size).toBe(0);
  });

  it("issues the approved key once and stays idempotent on polling", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      if (url.startsWith("https://api.mercadopago.com/v1/payments/search")) {
        return jsonResponse({ results: [approvedPayment(ORDER_ID)] });
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const expectedKey = paidLicenseKeyForOrder(ORDER_ID, "paid-key-secret");
    const first = await syncPlanPurchaseStatus(ORDER_ID);
    const second = await syncPlanPurchaseStatus(ORDER_ID);
    for (const result of [first, second]) {
      expect(result.ok).toBe(true);
      if (result.ok && result.status === "approved") {
        expect(result.key).toBe(expectedKey);
        expect(result.durationDays).toBe(7);
        expect(result.amountCents).toBe(1745);
      } else {
        expect.unreachable();
      }
    }
    expect(licenseStore.get(expectedKey)).toEqual({ code: expectedKey, duration_days: 7 });
    expect(licenseStore.size).toBe(1);
  });

  it("delivers the key through the signed webhook and ignores duplicates", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async (input) => {
      const url = requestUrl(input);
      if (url === "https://api.mercadopago.com/v1/payments/555") {
        return jsonResponse(approvedPayment(ORDER_ID));
      }
      return jsonResponse({ message: "unexpected" }, 500);
    });

    const expectedKey = paidLicenseKeyForOrder(ORDER_ID, "paid-key-secret");
    const first = await handleMercadoPagoWebhook(signedWebhookRequest("555"));
    expect(first.status).toBe(200);
    expect(licenseStore.get(expectedKey)?.duration_days).toBe(7);

    const second = await handleMercadoPagoWebhook(signedWebhookRequest("555"));
    expect(second.status).toBe(200);
    expect(licenseStore.size).toBe(1);
  });

  it("rejects webhooks with an invalid signature before querying the gateway", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async () => jsonResponse(approvedPayment(ORDER_ID)));

    const response = await handleMercadoPagoWebhook(signedWebhookRequest("555", "wrong-secret"));
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(licenseStore.size).toBe(0);
  });

  it.each(["0", "000", "-1", "invalid", "123/456", "1.5", ""])(
    "acknowledges invalid payment id %s without querying or issuing a key",
    async (paymentId) => {
      configurePaymentEnv();
      const response = await handleMercadoPagoWebhook(signedWebhookRequest(paymentId));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, ignored: true });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(licenseStore.size).toBe(0);
    },
  );

  it("acknowledges a simulated payment that does not exist", async () => {
    configurePaymentEnv();
    fetchMock.mockResolvedValue(jsonResponse({ message: "Payment not found" }, 404));
    const response = await handleMercadoPagoWebhook(signedWebhookRequest("123456"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, ignored: true });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(licenseStore.size).toBe(0);
  });

  it.each(["type=payment&data.id=555", "topic=payment&id=555"])(
    "accepts the payment notification query format %s",
    async (query) => {
      configurePaymentEnv();
      fetchMock.mockResolvedValue(jsonResponse(approvedPayment(ORDER_ID)));
      const signed = signedWebhookRequest("555");
      const request = new Request(`https://crispy.test/api/public/payments/mercadopago?${query}`, {
        method: "POST",
        headers: signed.headers,
      });
      const response = await handleMercadoPagoWebhook(request);
      expect(response.status).toBe(200);
      expect(licenseStore.size).toBe(1);
    },
  );

  it("requests a retry when the provider cannot be reached", async () => {
    configurePaymentEnv();
    fetchMock.mockRejectedValue(new Error("Connection failed"));
    const response = await handleMercadoPagoWebhook(signedWebhookRequest("555"));
    expect(response.status).toBe(500);
    expect(licenseStore.size).toBe(0);
  });

  it("does not issue a key for a pending payment notification", async () => {
    configurePaymentEnv();
    fetchMock.mockResolvedValue(jsonResponse({ ...approvedPayment(ORDER_ID), status: "pending" }));
    const response = await handleMercadoPagoWebhook(signedWebhookRequest("555"));
    expect(response.status).toBe(200);
    expect(licenseStore.size).toBe(0);
  });

  it("does not issue a key when the approved amount does not match the plan", async () => {
    configurePaymentEnv();
    fetchMock.mockImplementation(async () => jsonResponse(approvedPayment(ORDER_ID, 1)));

    const response = await handleMercadoPagoWebhook(signedWebhookRequest("555"));
    expect(response.status).toBe(200);
    expect(licenseStore.size).toBe(0);
  });
});
