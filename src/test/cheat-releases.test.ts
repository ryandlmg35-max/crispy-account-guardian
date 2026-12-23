import { describe, expect, it } from "vitest";

import {
  buildReleaseEntry,
  releaseDownloadUrl,
  releaseObjectPath,
  safeReleaseFileName,
  sanitizeReleaseEntry,
  sanitizeReleaseVersion,
} from "@/lib/cheat-releases-model";
import { buildPanelManifest } from "@/lib/launcher-ticket.server";

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);

describe("cheat releases model", () => {
  it("validates versions and sanitizes file names", () => {
    expect(sanitizeReleaseVersion("1.3")).toBe("1.3");
    expect(sanitizeReleaseVersion("v2.0-beta_1")).toBe("v2.0-beta_1");
    expect(sanitizeReleaseVersion("1.3 / hack")).toBeNull();
    expect(sanitizeReleaseVersion("")).toBeNull();
    expect(sanitizeReleaseVersion("x".repeat(25))).toBeNull();

    expect(safeReleaseFileName("C:\\tmp\\Crispy.exe")).toBe("Crispy.exe");
    expect(safeReleaseFileName("../../evil name.exe")).toBe("evil-name.exe");
    expect(safeReleaseFileName("")).toBe("arquivo.bin");
  });

  it("builds a release entry for CS2 with the bucket path inside updates/", () => {
    const path = releaseObjectPath("cs2", "1.3", SHA_A, "Crispy.exe");
    expect(path).toBe(`updates/cs2/1.3/${SHA_A.slice(0, 10)}-Crispy.exe`);
    expect(releaseDownloadUrl(path)).toBe(`/downloads/${path}`);

    const result = buildReleaseEntry(
      "cs2",
      "1.3",
      [{ artifact: "cheat", path, sha256: SHA_A }],
      null,
      "2026-12-23T16:00:00.000Z",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry).toEqual({
      publishedAt: "2026-12-23T16:00:00.000Z",
      cheatVersion: "1.3",
      cheatUrl: `/downloads/${path}`,
      cheatSha256: SHA_A,
    });
  });

  it("rejects missing required file, bad sha and path outside the game/version prefix", () => {
    const missing = buildReleaseEntry("bloodstrike", "1.3", []);
    expect(missing.ok).toBe(false);

    const badSha = buildReleaseEntry("bloodstrike", "1.3", [
      { artifact: "cheat", path: "updates/bloodstrike/1.3/0000000000-x.exe", sha256: "xyz" },
    ]);
    expect(badSha.ok).toBe(false);

    const outside = buildReleaseEntry("bloodstrike", "1.3", [
      { artifact: "cheat", path: `updates/cs2/1.3/${SHA_A.slice(0, 10)}-x.exe`, sha256: SHA_A },
    ]);
    expect(outside.ok).toBe(false);

    const wrongArtifact = buildReleaseEntry("r6", "1.3", [
      { artifact: "cheat", path: `updates/r6/1.3/${SHA_A.slice(0, 10)}-x.exe`, sha256: SHA_A },
    ]);
    expect(wrongArtifact.ok).toBe(false);
  });

  it("allows partial R6 updates while keeping previous fields", () => {
    const pkgPath = releaseObjectPath("r6", "1.0", SHA_A, "rcsr6.zip");
    const bypassPath = releaseObjectPath("r6", "1.1", SHA_B, "CrispyR6Bypass.exe");
    const previous = {
      publishedAt: "2026-12-23T15:00:00.000Z",
      packageVersion: "1.0",
      packageUrl: `/downloads/${pkgPath}`,
      packageSha256: SHA_A,
    };
    const result = buildReleaseEntry(
      "r6",
      "1.1",
      [{ artifact: "bypass", path: bypassPath, sha256: SHA_B }],
      previous,
      "2026-12-23T16:00:00.000Z",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.entry.packageVersion).toBe("1.1");
    expect(result.entry.packageUrl).toBe(`/downloads/${pkgPath}`);
    expect(result.entry.packageSha256).toBe(SHA_A);
    expect(result.entry.bypassUrl).toBe(`/downloads/${bypassPath}`);
    expect(result.entry.bypassSha256).toBe(SHA_B);
  });

  it("sanitizes stored entries and drops unknown or invalid fields", () => {
    expect(sanitizeReleaseEntry(null)).toBeNull();
    expect(sanitizeReleaseEntry({ publishedAt: "x" })).toBeNull();
    const cleaned = sanitizeReleaseEntry({
      publishedAt: "2026-12-23T16:00:00.000Z",
      cheatVersion: "1.3",
      cheatUrl: "/downloads/updates/cs2/1.3/abc-Crispy.exe",
      cheatSha256: SHA_A.toUpperCase(),
      evil: "nope",
      packageSha256: "broken",
    });
    expect(cleaned).toEqual({
      publishedAt: "2026-12-23T16:00:00.000Z",
      cheatVersion: "1.3",
      cheatUrl: "/downloads/updates/cs2/1.3/abc-Crispy.exe",
      cheatSha256: SHA_A,
    });
  });

  it("applies published releases over defaults in the panel manifest", () => {
    const url = "https://crispy.test/api/public/panel/manifest";
    const cs2Path = releaseObjectPath("cs2", "9.9", SHA_B, "Crispy.exe");
    const cs2 = buildPanelManifest("crispy", url, {
      cs2: {
        publishedAt: "2026-12-23T16:00:00.000Z",
        cheatVersion: "9.9",
        cheatUrl: `/downloads/${cs2Path}`,
        cheatSha256: SHA_B,
      },
    });
    expect(cs2.product).toBe("cs2");
    if (cs2.product !== "cs2") return;
    expect(cs2.cheatVersion).toBe("9.9");
    expect(cs2.cheatSha256).toBe(SHA_B);
    expect(cs2.cheatUrl).toBe(`https://crispy.test/downloads/${cs2Path}`);

    const bypassPath = releaseObjectPath("r6", "2.0", SHA_B, "CrispyR6Bypass.exe");
    const r6 = buildPanelManifest("r6", url, {
      r6: {
        publishedAt: "2026-12-23T16:00:00.000Z",
        packageVersion: "2.0",
        bypassUrl: `/downloads/${bypassPath}`,
        bypassSha256: SHA_B,
      },
    });
    if (r6.product !== "r6") throw new Error("expected r6");
    expect(r6.packageVersion).toBe("2.0");
    expect(r6.packageSha256).not.toBeNull();
    expect(r6.bypassSha256).toBe(SHA_B);
    expect(r6.bypassUrl).toBe(`https://crispy.test/downloads/${bypassPath}`);
  });
});
