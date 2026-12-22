import { createFileRoute } from "@tanstack/react-router";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

async function readTicket(request: Request): Promise<string | null> {
  if (request.method === "GET") {
    const ticket = new URL(request.url).searchParams.get("ticket");
    return ticket?.trim() || null;
  }
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { ticket?: unknown };
      return typeof body?.ticket === "string" && body.ticket.trim() ? body.ticket.trim() : null;
    }
    const form = await request.formData();
    const ticket = form.get("ticket");
    return typeof ticket === "string" && ticket.trim() ? ticket.trim() : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/public/launcher/authorize")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: async ({ request }) => {
        const ticket = await readTicket(request);
        if (!ticket) return json({ ok: false, message: "Ticket ausente." }, 400);
        const { authorizeLauncher } = await import("@/lib/launcher-ticket.server");
        const outcome = await authorizeLauncher(ticket, request.url);
        return json(outcome, outcome.ok ? 200 : outcome.status);
      },
      POST: async ({ request }) => {
        const ticket = await readTicket(request);
        if (!ticket) return json({ ok: false, message: "Ticket ausente." }, 400);
        const { authorizeLauncher } = await import("@/lib/launcher-ticket.server");
        const outcome = await authorizeLauncher(ticket, request.url);
        return json(outcome, outcome.ok ? 200 : outcome.status);
      },
    },
  },
});
