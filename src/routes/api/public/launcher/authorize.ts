import { createFileRoute } from "@tanstack/react-router";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, apikey, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cache-Control": "no-store",
};

function json(body: object, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders });
}

async function readTicketAndVersion(
  request: Request,
): Promise<{ ticket: string | null; launcherVersion: string | null }> {
  if (request.method === "GET") {
    const params = new URL(request.url).searchParams;
    const ticket = params.get("ticket");
    const version = params.get("version") ?? params.get("launcherVersion");
    return {
      ticket: ticket?.trim() || null,
      launcherVersion: version?.trim() || null,
    };
  }
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { ticket?: unknown; launcherVersion?: unknown };
      return {
        ticket:
          typeof body?.ticket === "string" && body.ticket.trim() ? body.ticket.trim() : null,
        launcherVersion:
          typeof body?.launcherVersion === "string" && body.launcherVersion.trim()
            ? body.launcherVersion.trim()
            : null,
      };
    }
    const form = await request.formData();
    const ticket = form.get("ticket");
    const version = form.get("launcherVersion");
    return {
      ticket: typeof ticket === "string" && ticket.trim() ? ticket.trim() : null,
      launcherVersion:
        typeof version === "string" && version.trim() ? version.trim() : null,
    };
  } catch {
    return { ticket: null, launcherVersion: null };
  }
}

async function handleAuthorize(request: Request): Promise<Response> {
  const { ticket, launcherVersion } = await readTicketAndVersion(request);
  if (!ticket) return json({ ok: false, message: "Ticket ausente." }, 400);
  const { isLauncherVersionSupported, launcherOutdatedPayload } =
    await import("@/lib/launcher-version");
  if (!isLauncherVersionSupported(launcherVersion)) {
    const outdated = launcherOutdatedPayload(launcherVersion);
    return json(outdated, outdated.status);
  }
  const { authorizeLauncher } = await import("@/lib/launcher-ticket.server");
  const outcome = await authorizeLauncher(ticket, request.url);
  return json(outcome, outcome.ok ? 200 : outcome.status);
}

export const Route = createFileRoute("/api/public/launcher/authorize")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: corsHeaders }),
      GET: async ({ request }) => handleAuthorize(request),
      POST: async ({ request }) => handleAuthorize(request),
    },
  },
});
