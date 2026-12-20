import { describe, expect, it } from "vitest";

import {
  formatDurationDays,
  generateLicenseKeyCode,
  licenseKeyStatus,
  normalizeLicenseKey,
} from "@/lib/license-key-model";

describe("Crispy activation keys", () => {
  it("generates keys in the CRISPY-XXXX-XXXX-XXXX format", () => {
    const code = generateLicenseKeyCode();
    expect(code).toMatch(/^CRISPY-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  it("normalizes lowercase and unformatted keys", () => {
    expect(normalizeLicenseKey("crispyabcd2345wxyz")).toBe("CRISPY-ABCD-2345-WXYZ");
    expect(normalizeLicenseKey("  crispy-abcd-2345-wxyz ")).toBe("CRISPY-ABCD-2345-WXYZ");
  });

  it("classifies key status by priority", () => {
    const now = new Date("2026-12-20T15:00:00.000Z").getTime();
    expect(licenseKeyStatus({ used_at: null, revoked_at: null, expires_at: null }, now)).toBe(
      "available",
    );
    expect(
      licenseKeyStatus(
        { used_at: null, revoked_at: null, expires_at: "2026-12-20T14:59:59.000Z" },
        now,
      ),
    ).toBe("expired");
    expect(
      licenseKeyStatus(
        { used_at: "2026-12-20T14:00:00.000Z", revoked_at: null, expires_at: null },
        now,
      ),
    ).toBe("used");
    expect(
      licenseKeyStatus(
        {
          used_at: "2026-12-20T14:00:00.000Z",
          revoked_at: "2026-12-20T14:30:00.000Z",
          expires_at: null,
        },
        now,
      ),
    ).toBe("revoked");
  });

  it("formats durations in Portuguese", () => {
    expect(formatDurationDays(1)).toBe("1 dia");
    expect(formatDurationDays(30)).toBe("30 dias");
  });
});
