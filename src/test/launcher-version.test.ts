import { afterEach, describe, expect, it } from "vitest";

import { LAUNCHER_DOWNLOAD } from "@/lib/games";
import {
  compareLauncherVersions,
  isLauncherVersionSupported,
  LAUNCHER_UPDATE_MESSAGE,
  launcherOutdatedPayload,
  minLauncherVersion,
} from "@/lib/launcher-version";

describe("launcher version gate", () => {
  const originalMinVersion = process.env["LAUNCHER_MIN_VERSION"];

  afterEach(() => {
    if (originalMinVersion === undefined) delete process.env["LAUNCHER_MIN_VERSION"];
    else process.env["LAUNCHER_MIN_VERSION"] = originalMinVersion;
  });

  it("compares dotted versions numerically", () => {
    expect(compareLauncherVersions("1.1", "1.0")).toBe(1);
    expect(compareLauncherVersions("1.0", "1.1")).toBe(-1);
    expect(compareLauncherVersions("1.1.0", "1.1")).toBe(0);
    expect(compareLauncherVersions("v1.10", "1.2")).toBe(1);
    expect(compareLauncherVersions("inválida", "1.1")).toBe(0);
  });

  it("blocks old launchers and accepts the published version", () => {
    expect(LAUNCHER_DOWNLOAD.version).toBe("1.3");
    expect(minLauncherVersion()).toBe("1.3");
    expect(isLauncherVersionSupported("1.3")).toBe(true);
    expect(isLauncherVersionSupported("1.2")).toBe(false);
    expect(isLauncherVersionSupported("1.1")).toBe(false);
    expect(isLauncherVersionSupported("1.1.9")).toBe(false);
    expect(isLauncherVersionSupported("1.0")).toBe(false);
    expect(isLauncherVersionSupported("2.0")).toBe(true);
    expect(isLauncherVersionSupported("1.0.9")).toBe(false);
    expect(isLauncherVersionSupported("")).toBe(false);
    expect(isLauncherVersionSupported(null)).toBe(false);
    expect(isLauncherVersionSupported(undefined)).toBe(false);
    expect(isLauncherVersionSupported("abc")).toBe(false);
  });

  it("allows raising the minimum through LAUNCHER_MIN_VERSION", () => {
    process.env["LAUNCHER_MIN_VERSION"] = "2.0";
    expect(minLauncherVersion()).toBe("2.0");
    expect(isLauncherVersionSupported("1.9")).toBe(false);
    expect(isLauncherVersionSupported("2.0")).toBe(true);
  });

  it("returns the update-required payload with site and download links", () => {
    const payload = launcherOutdatedPayload("1.0");
    expect(payload).toMatchObject({
      ok: false,
      launcherOutdated: true,
      status: 426,
      message: LAUNCHER_UPDATE_MESSAGE,
      launcherVersion: "1.0",
      minVersion: "1.3",
      currentVersion: "1.3",
      downloadUrl: "/api/public/launcher-download",
      siteUrl: "/",
    });
    expect(payload.message).toContain("desatualizado");
  });
});
