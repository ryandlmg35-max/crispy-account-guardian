import { describe, expect, it } from "vitest";

import {
  FREEZE_LIMIT,
  WEB_SESSION_HWID,
  WEB_SESSION_TTL_SECONDS,
  computeRedeemedExpiry,
  computeUnfrozenExpiry,
  deriveAccountStatus,
  freezeLedgerCode,
} from "@/lib/account-model";

describe("Crispy account model", () => {
  it("uses ledger codes that fit the license_keys code constraint and stay isolated", () => {
    const licenseId = "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d";
    const code = freezeLedgerCode(licenseId, 2);
    expect(code).toBe(`FRZ-${licenseId}-2`);
    expect(code.startsWith("FRZ-")).toBe(true);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
    expect(FREEZE_LIMIT).toBe(3);
    expect(WEB_SESSION_HWID).toBe("web-dashboard");
    expect(WEB_SESSION_TTL_SECONDS).toBe(7 * 24 * 60 * 60);
  });

  it("derives the account status in priority order", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    const future = "2026-12-25T12:00:00.000Z";
    const past = "2026-12-19T12:00:00.000Z";

    expect(deriveAccountStatus({ is_active: false, expires_at: future, frozen: true }, now)).toBe(
      "inactive",
    );
    expect(deriveAccountStatus({ is_active: true, expires_at: past, frozen: true }, now)).toBe(
      "frozen",
    );
    expect(deriveAccountStatus({ is_active: true, expires_at: past, frozen: false }, now)).toBe(
      "expired",
    );
    expect(deriveAccountStatus({ is_active: true, expires_at: future, frozen: false }, now)).toBe(
      "active",
    );
    expect(deriveAccountStatus({ is_active: true, expires_at: null, frozen: false }, now)).toBe(
      "active",
    );
  });

  it("adds the frozen elapsed time back to the expiry without counting while frozen", () => {
    const expiresAt = "2026-12-25T12:00:00.000Z";
    const frozenSince = "2026-12-20T12:00:00.000Z";
    const now = new Date("2026-12-23T12:00:00.000Z");
    expect(computeUnfrozenExpiry(expiresAt, frozenSince, now)).toBe("2026-12-28T12:00:00.000Z");
    expect(computeUnfrozenExpiry(null, frozenSince, now)).toBeNull();
    expect(computeUnfrozenExpiry(expiresAt, null, now)).toBe(expiresAt);
  });

  it("extends an active or expired licence from the correct base date on key redemption", () => {
    const now = new Date("2026-12-20T12:00:00.000Z");
    expect(computeRedeemedExpiry("2026-12-25T12:00:00.000Z", 30, now)).toBe(
      "2027-01-24T12:00:00.000Z",
    );
    expect(computeRedeemedExpiry("2026-12-10T12:00:00.000Z", 30, now)).toBe(
      "2027-01-19T12:00:00.000Z",
    );
    expect(computeRedeemedExpiry(null, 30, now)).toBeNull();
  });
});
