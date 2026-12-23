import { LAUNCHER_DOWNLOAD } from "./games";

export const LAUNCHER_UPDATE_MESSAGE =
  "Seu CrispyLauncher está desatualizado. Baixe a versão nova para continuar usando os cheats.";

function parseVersionParts(raw: string): number[] | null {
  const normalized = raw.trim().replace(/^v/i, "");
  if (!/^\d+(\.\d+)*$/.test(normalized)) return null;
  return normalized.split(".").map((part) => Number(part));
}

export function compareLauncherVersions(left: string, right: string): number {
  const a = parseVersionParts(left);
  const b = parseVersionParts(right);
  if (!a || !b) return 0;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/** Versão mínima aceita pelo servidor: `LAUNCHER_MIN_VERSION` ou a versão publicada em `LAUNCHER_DOWNLOAD`. */
export function minLauncherVersion(): string {
  return process.env["LAUNCHER_MIN_VERSION"]?.trim() || LAUNCHER_DOWNLOAD.version;
}

/**
 * Launcher antigo é bloqueado: a versão precisa ser igual ou mais nova que a mínima.
 * Requisição sem versão (launchers antigos) conta como desatualizada.
 */
export function isLauncherVersionSupported(raw: string | null | undefined): boolean {
  const version = (raw ?? "").trim();
  if (!version || !parseVersionParts(version)) return false;
  const minimum = minLauncherVersion();
  if (!parseVersionParts(minimum)) return false;
  return compareLauncherVersions(version, minimum) >= 0;
}

export function launcherOutdatedPayload(rawVersion?: string | null) {
  return {
    ok: false as const,
    launcherOutdated: true as const,
    status: 426,
    message: LAUNCHER_UPDATE_MESSAGE,
    launcherVersion: rawVersion?.trim() || null,
    minVersion: minLauncherVersion(),
    currentVersion: LAUNCHER_DOWNLOAD.version,
    downloadUrl: "/api/public/launcher-download",
    siteUrl: "/",
  };
}
