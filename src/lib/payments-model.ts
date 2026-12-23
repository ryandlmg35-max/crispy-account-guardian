import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import { formatFreeKeyFromDigest } from "./free-key-model";
import type { GameId } from "./games";
import { findPlanById, type CrispyPlan, type PlanId } from "./plans";

export const MERCADOPAGO_WEBHOOK_PATH = "/api/public/payments/mercadopago";
export const DEFAULT_PUBLIC_SITE_URL = "https://cispycheats.site";

const encoder = new TextEncoder();
const PAID_KEY_DOMAIN = "crispy-paid-key-v1";
const ORDER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidPurchaseOrderId(value: string): boolean {
  return ORDER_ID_PATTERN.test(value.trim());
}

export type PurchaseDisplayStatus = "pending" | "approved" | "rejected" | "cancelled" | "refunded";

export function mapMercadoPagoPaymentStatus(raw: string): PurchaseDisplayStatus {
  const status = raw.trim().toLowerCase();
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "cancelled") return "cancelled";
  if (status === "refunded" || status === "charged_back") return "refunded";
  return "pending";
}

export type PaymentValidationInput = {
  status: string;
  amountCents: number;
  planId: PlanId | null;
  currencyId?: string | null;
};

export const ACCEPTED_PAYMENT_CURRENCY = "BRL";

export function isApprovedPaymentForPlan(
  payment: PaymentValidationInput,
  plan: CrispyPlan,
): boolean {
  return (
    mapMercadoPagoPaymentStatus(payment.status) === "approved" &&
    payment.planId === plan.id &&
    payment.amountCents === plan.priceCents &&
    (payment.currencyId ?? "").trim().toUpperCase() === ACCEPTED_PAYMENT_CURRENCY
  );
}

export function planForPayment(payment: { planId: PlanId | null }): CrispyPlan | null {
  return payment.planId ? findPlanById(payment.planId) : null;
}

export function paidKeyPrefixForGame(game: GameId): string {
  if (game === "r6") return "R6";
  if (game === "bloodstrike") return "BS";
  if (game === "valorant") return "VAL";
  return "CRISPY";
}

// A key paga é derivada do ID do pedido (UUID) com HMAC. O UNIQUE de
// license_keys.code garante que webhooks repetidos não gerem keys duplicadas.
export function paidLicenseKeyForOrder(
  orderId: string,
  secret: string,
  game: GameId = "cs2",
): string {
  const normalized = orderId.trim().toLowerCase();
  if (!isValidPurchaseOrderId(normalized)) throw new Error("ORDER_ID_INVALID");
  if (!secret) throw new Error("PAID_KEY_SECRET_MISSING");
  const digest = hmac(
    sha256,
    encoder.encode(secret),
    encoder.encode(`${PAID_KEY_DOMAIN}:${normalized}`),
  );
  return formatFreeKeyFromDigest(digest, paidKeyPrefixForGame(game));
}

export function parseMercadoPagoSignature(
  header: string | null | undefined,
): { ts: string; v1: string } | null {
  if (!header) return null;
  let ts = "";
  let v1 = "";
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "ts") ts = value;
    else if (key === "v1") v1 = value;
  }
  return ts && v1 ? { ts, v1 } : null;
}

export function buildMercadoPagoManifest(dataId: string, requestId: string, ts: string): string {
  return `id:${dataId.trim().toLowerCase()};request-id:${requestId.trim()};ts:${ts.trim()};`;
}

export function signMercadoPagoManifest(manifest: string, secret: string): string {
  const digest = hmac(sha256, encoder.encode(secret), encoder.encode(manifest));
  let hex = "";
  for (const byte of digest) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

export function verifyMercadoPagoSignature(input: {
  header: string | null;
  requestId: string | null;
  dataId: string;
  secret: string;
}): boolean {
  const parsed = parseMercadoPagoSignature(input.header);
  const requestId = input.requestId?.trim() ?? "";
  const dataId = input.dataId.trim();
  if (!parsed || !requestId || !dataId || !input.secret) return false;
  const manifest = buildMercadoPagoManifest(dataId, requestId, parsed.ts);
  const expected = signMercadoPagoManifest(manifest, input.secret);
  const provided = parsed.v1.toLowerCase();
  if (expected.length !== provided.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  }
  return diff === 0;
}

export type PlanCheckoutResult =
  | {
      ok: true;
      orderId: string;
      planId: PlanId;
      amountCents: number;
      qrCode: string | null;
      qrCodeBase64: string | null;
      ticketUrl: string | null;
      expiresAt: string | null;
    }
  | { ok: false; code?: "not_configured" | "auth_required"; message: string };

export type PurchaseStatusResult =
  | {
      ok: true;
      orderId: string;
      status: "pending";
      planId: PlanId | null;
      amountCents: number;
      qrCode: string | null;
      qrCodeBase64: string | null;
      ticketUrl: string | null;
      expiresAt: string | null;
    }
  | {
      ok: true;
      orderId: string;
      status: "approved";
      planId: PlanId;
      amountCents: number;
      durationDays: number;
      key: string;
    }
  | {
      ok: true;
      orderId: string;
      status: "rejected" | "cancelled" | "refunded" | "not_found";
      message: string;
    }
  | { ok: false; code?: "not_configured"; message: string };
