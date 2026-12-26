import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { signedDownloadUrl, verifyDownloadToken } from "@/lib/download-gate.server";
import { buildPanelManifest } from "@/lib/launcher-ticket.server";

const ENV_KEYS = [
  "PRIVATE_DOWNLOADS_BUCKET",
  "DOWNLOAD_SIGNING_SECRET",
  "LAUNCHER_SECRET",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

afterEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
});

describe("Crispy gated downloads", () => {
  it("does not sign URLs when no private bucket is configured", () => {
    process.env["DOWNLOAD_SIGNING_SECRET"] = "test-download-secret";
    expect(signedDownloadUrl("/downloads/Crispy.exe", "https://crispy.test")).toBeNull();
    const manifest = buildPanelManifest("crispy", "https://crispy.test/api/public/panel/manifest");
    expect(manifest.product).toBe("cs2");
    if (manifest.product === "cs2") {
      expect(manifest.cheatUrl).toBe("https://crispy.test/downloads/Crispy.exe");
      expect(manifest.deadstarLoaderUrl).toBe(
        "https://crispy.test/downloads/updates/cs2/2.0/480dee8681-DeadstarLoader.exe",
      );
    }
  });

  it("signs short-lived download URLs and rejects tampering or expiry", () => {
    process.env["PRIVATE_DOWNLOADS_BUCKET"] = "crispy-private";
    process.env["DOWNLOAD_SIGNING_SECRET"] = "test-download-secret";
    const url = signedDownloadUrl("/downloads/Crispy.exe", "https://crispy.test");
    expect(url).not.toBeNull();
    const token = new URL(url ?? "").searchParams.get("token") ?? "";
    const now = Math.floor(Date.now() / 1000);
    const verified = verifyDownloadToken(token, now);
    expect(verified).toEqual({ ok: true, path: "/downloads/Crispy.exe" });
    expect(verifyDownloadToken(`${token}x`, now)).toEqual({ ok: false, status: 403 });
    expect(verifyDownloadToken(token, now + 10 * 60)).toEqual({ ok: false, status: 410 });
  });

  it("rewrites manifest URLs to signed links when a bucket is set", () => {
    process.env["PRIVATE_DOWNLOADS_BUCKET"] = "crispy-private";
    process.env["DOWNLOAD_SIGNING_SECRET"] = "test-download-secret";
    const manifest = buildPanelManifest(
      "bloodstrike",
      "https://crispy.test/api/public/panel/manifest",
    );
    expect(manifest.product).toBe("bloodstrike");
    if (manifest.product === "bloodstrike") {
      expect(manifest.cheatUrl).toContain("/api/public/download?token=");
      expect(manifest.cheatUrl).not.toContain("/downloads/bloodstrike");
    }
    const cs2 = buildPanelManifest("crispy", "https://crispy.test/api/public/panel/manifest");
    if (cs2.product !== "cs2") throw new Error("expected cs2");
    expect(cs2.cheatUrl).toContain("/api/public/download?token=");
    expect(cs2.deadstarLoaderUrl).toContain("/api/public/download?token=");
    expect(cs2.deadstarInjectorUrl).toContain("/api/public/download?token=");
    expect(cs2.deadstarDllUrl).toContain("/api/public/download?token=");
  });

  it("refuses to sign external or traversal paths", () => {
    process.env["PRIVATE_DOWNLOADS_BUCKET"] = "crispy-private";
    process.env["DOWNLOAD_SIGNING_SECRET"] = "test-download-secret";
    expect(signedDownloadUrl("https://evil.test/x.exe", "https://crispy.test")).toBeNull();
    expect(signedDownloadUrl("/downloads/../secret", "https://crispy.test")).toBeNull();
  });
});
