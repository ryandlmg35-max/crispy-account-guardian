import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { LauncherTicketResult } from "@/lib/launcher-ticket.server";

const launchTicketSchema = z.object({
  token: z.string().min(16).max(4096),
});

export const requestR6LaunchTicket = createServerFn({ method: "POST" })
  .inputValidator((input) => launchTicketSchema.parse(input))
  .handler(async ({ data }): Promise<LauncherTicketResult> => {
    const { createR6LaunchTicket } = await import("@/lib/launcher-ticket.server");
    return createR6LaunchTicket(data.token);
  });
