import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/payments/mercadopago")({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { ok: true, service: "crispy-payments" },
          { headers: { "Cache-Control": "no-store" } },
        ),
      POST: async ({ request }) => {
        const { handleMercadoPagoWebhook } = await import("@/lib/mercadopago.server");
        return handleMercadoPagoWebhook(request);
      },
    },
  },
});
