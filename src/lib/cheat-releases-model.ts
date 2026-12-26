export type CheatReleaseGame =
  | "cs2"
  | "cs2_deadstar"
  | "r6"
  | "bloodstrike"
  | "valorant"
  | "fortnite";

export type CheatReleaseEntry = {
  publishedAt: string;
  cheatUrl?: string;
  cheatSha256?: string;
  cheatVersion?: string;
  injectorUrl?: string;
  injectorSha256?: string;
  packageUrl?: string;
  packageSha256?: string;
  packageVersion?: string;
  bypassUrl?: string;
  bypassSha256?: string;
  driverUrl?: string;
  driverSha256?: string;
  kduUrl?: string;
  kduSha256?: string;
  kduDllUrl?: string;
  kduDllSha256?: string;
  dllUrl?: string;
  dllSha256?: string;
  offsetsUrl?: string;
  offsetsSha256?: string;
  loaderUrl?: string;
  loaderSha256?: string;
  hostUrl?: string;
  hostSha256?: string;
};

export type CheatReleases = Partial<Record<CheatReleaseGame, CheatReleaseEntry>>;

export type CheatReleaseStatusGame = {
  game: CheatReleaseGame;
  label: string;
  version: string;
  publishedAt: string | null;
  source: "painel" | "padrao";
  artifacts: Array<{
    id: string;
    label: string;
    required: boolean;
    sha256: string | null;
  }>;
};

export type CheatReleaseStatus = {
  games: CheatReleaseStatusGame[];
};

export type CheatReleaseArtifact = {
  id: string;
  label: string;
  fileLabel: string;
  urlField: keyof CheatReleaseEntry;
  shaField: keyof CheatReleaseEntry;
  required: boolean;
};

export type CheatReleaseForm = {
  game: CheatReleaseGame;
  label: string;
  versionField: keyof CheatReleaseEntry;
  artifacts: CheatReleaseArtifact[];
};

export const CHEAT_RELEASE_FORMS: Record<CheatReleaseGame, CheatReleaseForm> = {
  cs2: {
    game: "cs2",
    label: "CS2 (Crispy.exe externo)",
    versionField: "cheatVersion",
    artifacts: [
      {
        id: "cheat",
        label: "Crispy.exe",
        fileLabel: "Executável do CS2 (.exe)",
        urlField: "cheatUrl",
        shaField: "cheatSha256",
        required: true,
      },
    ],
  },
  cs2_deadstar: {
    game: "cs2_deadstar",
    label: "CS2 (Deadstar — segunda opção)",
    versionField: "cheatVersion",
    artifacts: [
      {
        id: "cheat",
        label: "Deadstar Loader (.exe)",
        fileLabel: "Loader do Deadstar (.exe)",
        urlField: "cheatUrl",
        shaField: "cheatSha256",
        required: true,
      },
      {
        id: "injector",
        label: "Injetor CS2 (cs2.exe)",
        fileLabel: "Injetor do CS2 (cs2.exe)",
        urlField: "injectorUrl",
        shaField: "injectorSha256",
        required: true,
      },
      {
        id: "dll",
        label: "DLL do cheat (ds-cs-internal-dll.dll)",
        fileLabel: "DLL do cheat (ds-cs-internal-dll.dll)",
        urlField: "dllUrl",
        shaField: "dllSha256",
        required: true,
      },
    ],
  },
  bloodstrike: {
    game: "bloodstrike",
    label: "BloodStrike (BloodStrikePro_nokey.exe)",
    versionField: "cheatVersion",
    artifacts: [
      {
        id: "cheat",
        label: "BloodStrikePro_nokey.exe",
        fileLabel: "Executável do BloodStrike (.exe)",
        urlField: "cheatUrl",
        shaField: "cheatSha256",
        required: true,
      },
    ],
  },
  valorant: {
    game: "valorant",
    label: "Valorant (valorant_patched.exe)",
    versionField: "cheatVersion",
    artifacts: [
      {
        id: "cheat",
        label: "valorant_patched.exe",
        fileLabel: "Executável do Valorant (.exe)",
        urlField: "cheatUrl",
        shaField: "cheatSha256",
        required: true,
      },
    ],
  },
  r6: {
    game: "r6",
    label: "Rainbow Six Siege",
    versionField: "packageVersion",
    artifacts: [
      {
        id: "package",
        label: "Pacote R6 (.zip)",
        fileLabel: "Pacote R6 (.zip)",
        urlField: "packageUrl",
        shaField: "packageSha256",
        required: false,
      },
      {
        id: "bypass",
        label: "CrispyR6Bypass.exe",
        fileLabel: "Bypass (CrispyR6Bypass.exe)",
        urlField: "bypassUrl",
        shaField: "bypassSha256",
        required: false,
      },
    ],
  },
  fortnite: {
    game: "fortnite",
    label: "Fortnite",
    versionField: "packageVersion",
    artifacts: [
      {
        id: "driver",
        label: "Driver KM (.sys)",
        fileLabel: "fortnite-driver.sys",
        urlField: "driverUrl",
        shaField: "driverSha256",
        required: false,
      },
      {
        id: "kdu",
        label: "KDU.exe",
        fileLabel: "KDU.exe",
        urlField: "kduUrl",
        shaField: "kduSha256",
        required: false,
      },
      {
        id: "kduDll",
        label: "drv64.dll",
        fileLabel: "drv64.dll",
        urlField: "kduDllUrl",
        shaField: "kduDllSha256",
        required: false,
      },
      {
        id: "dll",
        label: "fortnite-usermode.dll",
        fileLabel: "fortnite-usermode.dll",
        urlField: "dllUrl",
        shaField: "dllSha256",
        required: false,
      },
      {
        id: "offsets",
        label: "offsets.ini",
        fileLabel: "offsets.ini",
        urlField: "offsetsUrl",
        shaField: "offsetsSha256",
        required: false,
      },
      {
        id: "loader",
        label: "fortnite-loader.exe",
        fileLabel: "fortnite-loader.exe",
        urlField: "loaderUrl",
        shaField: "loaderSha256",
        required: false,
      },
      {
        id: "host",
        label: "fortnite-host.exe",
        fileLabel: "fortnite-host.exe",
        urlField: "hostUrl",
        shaField: "hostSha256",
        required: false,
      },
    ],
  },
};

export const CHEAT_RELEASE_GAMES: CheatReleaseGame[] = [
  "cs2",
  "cs2_deadstar",
  "r6",
  "bloodstrike",
  "valorant",
  "fortnite",
];

export function isCheatReleaseGame(value: string): value is CheatReleaseGame {
  return (CHEAT_RELEASE_GAMES as string[]).includes(value);
}

export function isSha256Hex(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value.trim());
}

export function sanitizeReleaseVersion(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > 24) return null;
  return /^[0-9A-Za-z._-]+$/.test(value) ? value : null;
}

export function safeReleaseFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .trim()
    .replace(/[^0-9A-Za-z._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return cleaned || "arquivo.bin";
}

/** Pasta no bucket para os builds do cheat (Deadstar divide updates/cs2 com o Crispy). */
export function releaseStorageGame(game: CheatReleaseGame): string {
  return game === "cs2_deadstar" ? "cs2" : game;
}

/** Caminho no bucket privado (sem `/downloads/`) onde o build novo é guardado. */
export function releaseObjectPath(
  game: CheatReleaseGame,
  version: string,
  sha256: string,
  fileName: string,
): string {
  const sha = sha256.trim().toLowerCase();
  return `updates/${releaseStorageGame(game)}/${version}/${sha.slice(0, 10)}-${safeReleaseFileName(fileName)}`;
}

/** URL pública do arquivo no mesmo formato assinado pelo gate de downloads. */
export function releaseDownloadUrl(objectPath: string): string {
  return `/downloads/${objectPath.replace(/^\/+/, "")}`;
}

export type ReleaseUpload = {
  artifact: string;
  path: string;
  sha256: string;
};

export type BuildReleaseEntryResult =
  | { ok: true; entry: CheatReleaseEntry }
  | { ok: false; message: string };

/**
 * Monta a entrada do release com os campos do manifesto. Para R6/Fortnite aceita atualização
 * parcial (só o arquivo que mudou), mantendo os demais campos da entrada anterior.
 */
export function buildReleaseEntry(
  game: CheatReleaseGame,
  rawVersion: string,
  uploads: ReleaseUpload[],
  previous: CheatReleaseEntry | null = null,
  now: string = new Date().toISOString(),
): BuildReleaseEntryResult {
  const form = CHEAT_RELEASE_FORMS[game];
  const version = sanitizeReleaseVersion(rawVersion);
  if (!version) {
    return { ok: false, message: "Versão inválida. Use números, letras, ponto, hífen ou _ (até 24 caracteres)." };
  }
  if (!uploads.length) {
    return { ok: false, message: "Escolha pelo menos um arquivo para enviar." };
  }
  const byArtifact = new Map<string, ReleaseUpload>();
  for (const upload of uploads) {
    const artifact = form.artifacts.find((item) => item.id === upload.artifact);
    if (!artifact) return { ok: false, message: `Arquivo desconhecido para ${form.label}.` };
    if (byArtifact.has(upload.artifact)) {
      return { ok: false, message: `Arquivo duplicado: ${artifact.label}.` };
    }
    const sha = upload.sha256.trim().toLowerCase();
    if (!isSha256Hex(sha)) {
      return { ok: false, message: `SHA-256 inválido para ${artifact.label}.` };
    }
    const path = upload.path.replace(/^\/+/, "");
    const prefix = `updates/${releaseStorageGame(game)}/${version}/`;
    if (
      !path.startsWith(prefix) ||
      path.includes("..") ||
      !/^[0-9A-Za-z._/-]+$/.test(path) ||
      !path.slice(prefix.length).startsWith(`${sha.slice(0, 10)}-`)
    ) {
      return { ok: false, message: `Caminho de upload inválido para ${artifact.label}.` };
    }
    byArtifact.set(upload.artifact, { artifact: upload.artifact, path, sha256: sha });
  }
  for (const artifact of form.artifacts) {
    if (artifact.required && !byArtifact.has(artifact.id)) {
      return { ok: false, message: `Envie o arquivo principal: ${artifact.label}.` };
    }
  }

  const entry: CheatReleaseEntry = {
    ...(previous ?? { publishedAt: now }),
    publishedAt: now,
    [form.versionField]: version,
  };
  for (const artifact of form.artifacts) {
    const upload = byArtifact.get(artifact.id);
    if (!upload) continue;
    entry[artifact.urlField] = releaseDownloadUrl(upload.path);
    entry[artifact.shaField] = upload.sha256;
  }
  return { ok: true, entry };
}

export function sanitizeReleaseEntry(raw: unknown): CheatReleaseEntry | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const allowedFields: Array<keyof CheatReleaseEntry> = [
    "cheatUrl",
    "cheatSha256",
    "cheatVersion",
    "injectorUrl",
    "injectorSha256",
    "packageUrl",
    "packageSha256",
    "packageVersion",
    "bypassUrl",
    "bypassSha256",
    "driverUrl",
    "driverSha256",
    "kduUrl",
    "kduSha256",
    "kduDllUrl",
    "kduDllSha256",
    "dllUrl",
    "dllSha256",
    "offsetsUrl",
    "offsetsSha256",
    "loaderUrl",
    "loaderSha256",
    "hostUrl",
    "hostSha256",
  ];
  const entry: CheatReleaseEntry = {
    publishedAt:
      typeof record["publishedAt"] === "string" ? record["publishedAt"].slice(0, 40) : "",
  };
  for (const field of allowedFields) {
    const value = record[field];
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 512) continue;
    if (field.endsWith("Sha256")) {
      if (!isSha256Hex(trimmed)) continue;
      entry[field] = trimmed.toLowerCase();
    } else {
      entry[field] = trimmed;
    }
  }
  return Object.keys(entry).length > 1 ? entry : null;
}
