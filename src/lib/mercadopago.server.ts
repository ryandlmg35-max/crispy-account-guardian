import {
  DEFAULT_PUBLIC_SITE_URL,
  MERCADOPAGO_WEBHOOK_PATH,
  isApprovedPaymentForPlan,
  isValidPurchaseOrderId,
  mapMercadoPagoPaymentStatus,
  paidLicenseKeyForOrder,
  planForPayment,
  verifyMercadoPagoSignature,
  type PlanCheckoutResult,
  type PurchaseDisplayStatus,
  type PurchaseStatusResult,
} from "./payments-model";
import { gameById } from "./games";
import { findPlanById, isPlanId, type CrispyPlan, type PlanId } from "./plans";
import { licenseKeysTable } from "./license-keys.server";

const MP_API_BASE = "https://api.mercadopago.com";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function envValue(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function mercadoPagoAccessToken(): string {
  return envValue("MERCADOPAGO_ACCESS_TOKEN");
}

export function mercadoPagoWebhookSecret(): string {
  return envValue("MERCADOPAGO_WEBHOOK_SECRET");
}

export function publicSiteUrl(): string {
  const raw = envValue("PUBLIC_SITE_URL") || DEFAULT_PUBLIC_SITE_URL;
  return raw.replace(/\/+$/, "");
}

export function paymentsConfigured(): boolean {
  return Boolean(mercadoPagoAccessToken());
}

function paidKeySecret(): string {
  const secret =
    envValue("PAID_KEY_SECRET") ||
    envValue("FREE_KEY_SECRET") ||
    envValue("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret) throw new Error("PAID_KEY_SECRET_MISSING");
  return secret;
}

type MpRawPayment = {
  id?: string | number | null;
  status?: string | null;
  external_reference?: string | null;
  transaction_amount?: string | number | null;
  currency_id?: string | null;
  date_created?: string | null;
  date_of_expiration?: string | null;
  metadata?: unknown;
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string | null;
      qr_code_base64?: string | null;
      ticket_url?: string | null;
    } | null;
  } | null;
};

type NormalizedPayment = {
  id: string;
  status: string;
  externalReference: string | null;
  amountCents: number;
  currencyId: string;
  accountUsername: string | null;
  planId: PlanId | null;
  qrCode: string | null;
  qrCodeBase64: string | null;
  ticketUrl: string | null;
  expiresAt: string | null;
  dateCreated: string | null;
};

function metadataPlanId(metadata: unknown): PlanId | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)["plan_id"];
  return isPlanId(value) ? value : null;
}

function metadataAccountUsername(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const value = (metadata as Record<string, unknown>)["account_username"];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 64) : null;
}

function normalizePayment(raw: MpRawPayment): NormalizedPayment | null {
  if (raw.id === undefined || raw.id === null) return null;
  const id = String(raw.id).trim();
  if (!id) return null;
  const amount = Number(raw.transaction_amount);
  const txn = raw.point_of_interaction?.transaction_data ?? null;
  return {
    id,
    status: typeof raw.status === "string" ? raw.status : "",
    externalReference:
      typeof raw.external_reference === "string" && raw.external_reference.trim()
        ? raw.external_reference.trim()
        : null,
    amountCents: Number.isFinite(amount) ? Math.round(amount * 100) : 0,
    currencyId: typeof raw.currency_id === "string" ? raw.currency_id.trim().toUpperCase() : "",
    accountUsername: metadataAccountUsername(raw.metadata),
    planId: metadataPlanId(raw.metadata),
    qrCode: typeof txn?.qr_code === "string" && txn.qr_code ? txn.qr_code : null,
    qrCodeBase64:
      typeof txn?.qr_code_base64 === "string" && txn.qr_code_base64 ? txn.qr_code_base64 : null,
    ticketUrl: typeof txn?.ticket_url === "string" && txn.ticket_url ? txn.ticket_url : null,
    expiresAt:
      typeof raw.date_of_expiration === "string" && raw.date_of_expiration
        ? raw.date_of_expiration
        : null,
    dateCreated: typeof raw.date_created === "string" ? raw.date_created : null,
  };
}

type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

function describeApiError(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "unknown_error";
  const record = payload as Record<string, unknown>;
  const message = typeof record["message"] === "string" ? record["message"] : "";
  const error = typeof record["error"] === "string" ? record["error"] : "";
  const causes = Array.isArray(record["cause"]) ? record["cause"] : [];
  const firstCause =
    causes[0] && typeof causes[0] === "object" ? (causes[0] as Record<string, unknown>) : null;
  const causeDescription =
    firstCause && typeof firstCause["description"] === "string" ? firstCause["description"] : "";
  return (
    [message, error, causeDescription].filter(Boolean).join(" | ").slice(0, 300) || "unknown_error"
  );
}

async function mpRequest<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const token = mercadoPagoAccessToken();
  if (!token) return { ok: false, status: 503, error: "not_configured" };
  try {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const response = await fetch(`${MP_API_BASE}${path}`, { ...init, headers });
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      return { ok: false, status: response.status, error: describeApiError(payload) };
    }
    return { ok: true, data: payload as T };
  } catch {
    return { ok: false, status: 0, error: "network_error" };
  }
}

function planDescription(plan: CrispyPlan): string {
  const game = gameById(plan.game);
  const owner = plan.game === "cs2" ? "Crispy" : `Crispy ${game.shortName}`;
  return `${owner} ${plan.name} — ${plan.durationLabel}`;
}

async function createPixPayment(
  orderId: string,
  plan: CrispyPlan,
  email: string,
  account: { username: string; product: string },
): Promise<{ ok: true; payment: NormalizedPayment } | { ok: false; message: string }> {
  const body = {
    transaction_amount: plan.priceCents / 100,
    description: planDescription(plan),
    payment_method_id: "pix",
    external_reference: orderId,
    notification_url: `${publicSiteUrl()}${MERCADOPAGO_WEBHOOK_PATH}`,
    payer: { email },
    metadata: {
      plan_id: plan.id,
      game_id: plan.game,
      order_id: orderId,
      account_username: account.username,
      account_product: account.product,
    },
  };
  const result = await mpRequest<MpRawPayment>("/v1/payments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Idempotency-Key": orderId },
    body: JSON.stringify(body),
  });
  if (!result.ok) {
    console.error("[mercadopago] create payment failed", result.status, result.error);
    return {
      ok: false,
      message: "Não foi possível gerar o Pix agora. Tente novamente em instantes.",
    };
  }
  const payment = normalizePayment(result.data);
  if (!payment) {
    console.error("[mercadopago] create payment returned no id");
    return { ok: false, message: "Resposta inválida do Mercado Pago. Tente novamente." };
  }
  return { ok: true, payment };
}

export async function startPlanCheckout(
  planId: string,
  rawEmail: string,
  account: { username: string; product: string },
): Promise<PlanCheckoutResult> {
  const plan = findPlanById(planId);
  if (!plan) return { ok: false, message: "Plano inválido." };
  const username = account.username.trim();
  if (!username) {
    return {
      ok: false,
      code: "auth_required",
      message: "Entre na sua conta Crispy para comprar. Sua key fica vinculada à conta.",
    };
  }
  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, message: "Informe um e-mail válido para o pagamento." };
  }
  if (!paymentsConfigured()) {
    return {
      ok: false,
      code: "not_configured",
      message: "Pagamento Pix não está ativado neste servidor.",
    };
  }
  const orderId = crypto.randomUUID();
  const created = await createPixPayment(orderId, plan, email, {
    username,
    product: account.product,
  });
  if (!created.ok) return { ok: false, message: created.message };
  const payment = created.payment;
  return {
    ok: true,
    orderId,
    planId: plan.id,
    amountCents: plan.priceCents,
    qrCode: payment.qrCode,
    qrCodeBase64: payment.qrCodeBase64,
    ticketUrl: payment.ticketUrl,
    expiresAt: payment.expiresAt,
  };
}

async function issuePaidLicenseKey(
  orderId: string,
  plan: CrispyPlan,
): Promise<{ ok: true; key: string } | { ok: false }> {
  let code: string;
  try {
    code = paidLicenseKeyForOrder(orderId, paidKeySecret(), plan.game);
  } catch {
    return { ok: false };
  }
  try {
    const existing = await licenseKeysTable<{ code: string }>()
      .select("code")
      .eq("code", code)
      .maybeSingle();
    if (existing.error) return { ok: false };
    if (existing.data) return { ok: true, key: existing.data.code };

    const inserted = await licenseKeysTable<{ code: string }>()
      .insert({ code, duration_days: plan.durationDays, expires_at: null })
      .select("code")
      .single();
    if (!inserted.error && inserted.data) return { ok: true, key: inserted.data.code };

    if (inserted.error?.code === "23505") {
      const retry = await licenseKeysTable<{ code: string }>()
        .select("code")
        .eq("code", code)
        .maybeSingle();
      if (!retry.error && retry.data) return { ok: true, key: retry.data.code };
    }
    console.error(
      "[mercadopago] failed to issue paid key",
      inserted.error?.code ?? "unknown_error",
    );
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

async function findPaymentForOrder(
  orderId: string,
): Promise<{ ok: true; payment: NormalizedPayment | null } | { ok: false }> {
  const query = new URLSearchParams({
    external_reference: orderId,
    sort: "date_created",
    criteria: "desc",
  });
  const result = await mpRequest<{ results?: MpRawPayment[] }>(
    `/v1/payments/search?${query.toString()}`,
    { method: "GET" },
  );
  if (!result.ok) {
    console.error("[mercadopago] payment search failed", result.status, result.error);
    return { ok: false };
  }
  const rawList = Array.isArray(result.data?.results) ? result.data.results : [];
  const payments = rawList
    .map(normalizePayment)
    .filter((payment): payment is NormalizedPayment => payment !== null)
    .filter((payment) => payment.externalReference?.toLowerCase() === orderId.toLowerCase())
    .sort((a, b) => (b.dateCreated ?? "").localeCompare(a.dateCreated ?? ""));
  const approved =
    payments.find((payment) => mapMercadoPagoPaymentStatus(payment.status) === "approved") ?? null;
  return { ok: true, payment: approved ?? payments[0] ?? null };
}

function statusFailureMessage(status: PurchaseDisplayStatus): string {
  switch (status) {
    case "rejected":
      return "O pagamento foi recusado pelo Mercado Pago. Gere um novo Pix e tente novamente.";
    case "cancelled":
      return "O pagamento Pix foi cancelado ou expirou. Gere um novo Pix para concluir.";
    case "refunded":
      return "Este pagamento foi estornado. Fale com o suporte se precisar de ajuda.";
    default:
      return "Pagamento ainda não confirmado.";
  }
}

export async function syncPlanPurchaseStatus(
  rawOrderId: string,
  sessionToken?: string,
): Promise<PurchaseStatusResult> {
  const orderId = rawOrderId.trim().toLowerCase();
  if (!isValidPurchaseOrderId(orderId)) {
    return { ok: false, message: "Pedido inválido." };
  }
  if (!paymentsConfigured()) {
    return {
      ok: false,
      code: "not_configured",
      message: "Pagamento Pix não está ativado neste servidor.",
    };
  }
  const found = await findPaymentForOrder(orderId);
  if (!found.ok) {
    return {
      ok: false,
      message: "Não foi possível consultar o pagamento agora. Tente novamente.",
    };
  }
  const payment = found.payment;
  if (!payment) {
    return {
      ok: true,
      orderId,
      status: "not_found",
      message: "Pagamento ainda não encontrado.",
    };
  }

  const displayStatus = mapMercadoPagoPaymentStatus(payment.status);
  const plan = planForPayment(payment);
  if (displayStatus === "approved") {
    if (!plan || !isApprovedPaymentForPlan(payment, plan)) {
      console.error("[mercadopago] approved payment failed validation", {
        orderId,
        amountCents: payment.amountCents,
        planId: payment.planId,
      });
      return {
        ok: true,
        orderId,
        status: "rejected",
        message: "O pagamento não corresponde ao plano escolhido. Fale com o suporte.",
      };
    }
    // Pedidos novos carregam a conta compradora no metadata do Mercado Pago. A key só é
    // revelada para a sessão dessa conta; pedidos antigos (sem metadata) seguem como antes.
    if (payment.accountUsername) {
      let ownerUsername = "";
      if (sessionToken) {
        try {
          const { resolveWebSessionLicense } = await import("./account.server");
          const session = await resolveWebSessionLicense(sessionToken);
          if (session.ok) ownerUsername = session.license.username.trim().toLowerCase();
        } catch {
          ownerUsername = "";
        }
      }
      if (!ownerUsername || ownerUsername !== payment.accountUsername.trim().toLowerCase()) {
        return {
          ok: false,
          message: "Entre na conta que fez a compra para ver a key deste pedido.",
        };
      }
    }
    const issued = await issuePaidLicenseKey(orderId, plan);
    if (!issued.ok) {
      return {
        ok: false,
        message:
          "Pagamento aprovado, mas não foi possível liberar a key agora. Aguarde alguns segundos e tente novamente.",
      };
    }
    return {
      ok: true,
      orderId,
      status: "approved",
      planId: plan.id,
      amountCents: payment.amountCents,
      durationDays: plan.durationDays,
      key: issued.key,
    };
  }

  if (displayStatus === "pending") {
    return {
      ok: true,
      orderId,
      status: "pending",
      planId: payment.planId,
      amountCents: payment.amountCents || (plan?.priceCents ?? 0),
      qrCode: payment.qrCode,
      qrCodeBase64: payment.qrCodeBase64,
      ticketUrl: payment.ticketUrl,
      expiresAt: payment.expiresAt,
    };
  }

  return {
    ok: true,
    orderId,
    status: displayStatus,
    message: statusFailureMessage(displayStatus),
  };
}

async function fetchPaymentById(
  paymentId: string,
): Promise<{ ok: true; payment: NormalizedPayment | null } | { ok: false }> {
  const result = await mpRequest<MpRawPayment>(`/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
  });
  if (!result.ok) {
    if (result.status === 404) return { ok: true, payment: null };
    console.error("[mercadopago] fetch payment failed", result.status, result.error);
    return { ok: false };
  }
  return { ok: true, payment: normalizePayment(result.data) };
}

function webhookJson(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function handleMercadoPagoWebhook(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let parsedBody: Record<string, unknown> = {};
  const rawBody = await request.text().catch(() => "");
  if (rawBody.trim()) {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        parsedBody = parsed as Record<string, unknown>;
      } else {
        return webhookJson({ ok: false, message: "JSON inválido." }, 400);
      }
    } catch {
      return webhookJson({ ok: false, message: "JSON inválido." }, 400);
    }
  }

  const queryDataId = url.searchParams.get("data.id")?.trim() ?? "";
  const bodyData = parsedBody["data"];
  const bodyDataRecord =
    bodyData && typeof bodyData === "object" && !Array.isArray(bodyData)
      ? (bodyData as Record<string, unknown>)
      : null;
  const bodyDataValue = bodyDataRecord?.["id"];
  const bodyDataId =
    bodyDataValue !== undefined && bodyDataValue !== null ? String(bodyDataValue).trim() : "";
  const legacyId = url.searchParams.get("id")?.trim() ?? "";
  const paymentId = queryDataId || bodyDataId || legacyId;

  const queryType = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? "";
  const bodyType = typeof parsedBody["type"] === "string" ? parsedBody["type"] : "";
  const type = (queryType || bodyType).trim().toLowerCase();
  const action =
    typeof parsedBody["action"] === "string" ? parsedBody["action"].trim().toLowerCase() : "";
  const isPaymentEvent = type === "payment" || action.startsWith("payment");
  // Simulator and unsolicited notifications may carry zero or non-payment IDs.
  // Acknowledge them without querying the provider or issuing a license key.
  if (!isPaymentEvent || !/^\d+$/.test(paymentId) || /^0+$/.test(paymentId)) {
    return webhookJson({ ok: true, ignored: true });
  }

  const secret = mercadoPagoWebhookSecret();
  if (secret) {
    const valid = verifyMercadoPagoSignature({
      header: request.headers.get("x-signature"),
      requestId: request.headers.get("x-request-id"),
      dataId: paymentId,
      secret,
    });
    if (!valid) return webhookJson({ ok: false, message: "Assinatura inválida." }, 401);
  }

  const fetched = await fetchPaymentById(paymentId);
  if (!fetched.ok) {
    return webhookJson({ ok: false, message: "Falha ao consultar pagamento." }, 500);
  }
  const payment = fetched.payment;
  if (!payment) return webhookJson({ ok: true, ignored: true });
  if (mapMercadoPagoPaymentStatus(payment.status) !== "approved") {
    return webhookJson({ ok: true, ignored: true });
  }
  if (!payment.externalReference || !isValidPurchaseOrderId(payment.externalReference)) {
    console.error("[mercadopago] approved payment without valid order reference");
    return webhookJson({ ok: true, ignored: true });
  }
  const orderId = payment.externalReference.trim().toLowerCase();
  const plan = planForPayment(payment);
  if (!plan || !isApprovedPaymentForPlan(payment, plan)) {
    console.error("[mercadopago] approved payment failed validation", {
      orderId,
      amountCents: payment.amountCents,
      planId: payment.planId,
    });
    return webhookJson({ ok: true, ignored: true });
  }
  const issued = await issuePaidLicenseKey(orderId, plan);
  if (!issued.ok) {
    return webhookJson({ ok: false, message: "Falha ao liberar key." }, 500);
  }
  return webhookJson({ ok: true });
}
