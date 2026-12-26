import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  CHEAT_RELEASE_FORMS,
  CHEAT_RELEASE_GAMES,
  type CheatReleaseGame,
  type CheatReleaseStatus,
  type CheatReleaseStatusGame,
} from "./cheat-releases-model";
import type { Cs2PanelManifest } from "./launcher-ticket.server";
import { requireSupabaseAdmin } from "./auth-middleware";

const gameSchema = z.enum([
  "cs2",
  "cs2_deadstar",
  "r6",
  "bloodstrike",
  "valorant",
  "fortnite",
]);

const prepareSchema = z.object({
  game: gameSchema,
  version: z.string().trim().min(1).max(24),
  fileName: z.string().trim().min(1).max(160),
  sha256: z.string().trim().regex(/^[0-9a-f]{64}$/i),
});

const publishSchema = z.object({
  game: gameSchema,
  version: z.string().trim().min(1).max(24),
  uploads: z
    .array(
      z.object({
        artifact: z.string().trim().min(1).max(32),
        path: z.string().trim().min(1).max(240),
        sha256: z.string().trim().regex(/^[0-9a-f]{64}$/i),
      }),
    )
    .min(1)
    .max(10),
});

const resetSchema = z.object({ game: gameSchema });

const STATUS_ORIGIN = "https://cispycheats.site/api/public/panel/manifest";

export const getCheatReleaseStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => z.object({}).parse(input ?? {}))
  .handler(async (): Promise<CheatReleaseStatus> => {
    const [{ getCheatReleases }, { buildRawPanelManifest }] = await Promise.all([
      import("./cheat-releases.server"),
      import("./launcher-ticket.server"),
    ]);
    const releases = await getCheatReleases({ fresh: true });
    const cs2Raw = buildRawPanelManifest("crispy", STATUS_ORIGIN, releases) as Cs2PanelManifest;
    const rawByGame: Record<CheatReleaseGame, Record<string, unknown>> = {
      cs2: cs2Raw as unknown as Record<string, unknown>,
      cs2_deadstar: {
        cheatVersion: cs2Raw.deadstarVersion,
        cheatUrl: cs2Raw.deadstarLoaderUrl,
        cheatSha256: cs2Raw.deadstarLoaderSha256,
        injectorUrl: cs2Raw.deadstarInjectorUrl,
        injectorSha256: cs2Raw.deadstarInjectorSha256,
        dllUrl: cs2Raw.deadstarDllUrl,
        dllSha256: cs2Raw.deadstarDllSha256,
      },
      r6: buildRawPanelManifest("r6", STATUS_ORIGIN, releases) as unknown as Record<
        string,
        unknown
      >,
      bloodstrike: buildRawPanelManifest("bloodstrike", STATUS_ORIGIN, releases) as unknown as Record<
        string,
        unknown
      >,
      valorant: buildRawPanelManifest("valorant", STATUS_ORIGIN, releases) as unknown as Record<
        string,
        unknown
      >,
      fortnite: buildRawPanelManifest("fortnite", STATUS_ORIGIN, releases) as unknown as Record<
        string,
        unknown
      >,
    };

    const games: CheatReleaseStatusGame[] = CHEAT_RELEASE_GAMES.map((game) => {
      const form = CHEAT_RELEASE_FORMS[game];
      const raw = rawByGame[game];
      const entry = releases[game] ?? null;
      const version = typeof raw[form.versionField] === "string" ? String(raw[form.versionField]) : "";
      return {
        game,
        label: form.label,
        version,
        publishedAt: entry?.publishedAt ?? null,
        source: entry ? "painel" : "padrao",
        artifacts: form.artifacts.map((artifact) => ({
          id: artifact.id,
          label: artifact.label,
          required: artifact.required,
          sha256: typeof raw[artifact.shaField] === "string" ? String(raw[artifact.shaField]) : null,
        })),
      };
    });
    return { games };
  });

export const prepareCheatReleaseUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => prepareSchema.parse(input))
  .handler(async ({ data }) => {
    const { createCheatReleaseUpload } = await import("./cheat-releases.server");
    return createCheatReleaseUpload(data);
  });

export const publishCheatReleaseFromPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => publishSchema.parse(input))
  .handler(async ({ data }) => {
    const { publishCheatRelease } = await import("./cheat-releases.server");
    const result = await publishCheatRelease(data);
    if (!result.ok) return result;
    return { ok: true as const, game: result.game };
  });

export const resetCheatReleaseFromPanel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAdmin])
  .inputValidator((input) => resetSchema.parse(input))
  .handler(async ({ data }) => {
    const { resetCheatRelease } = await import("./cheat-releases.server");
    return resetCheatRelease(data.game);
  });
