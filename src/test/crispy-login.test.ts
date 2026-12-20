import { describe, expect, it } from "vitest";

import { getLicenseAccessError } from "@/lib/crispy-login";

const now = new Date("2026-12-20T15:00:00.000Z");
const activeLicense = {
  is_active: true,
  expires_at: null,
  hwid: null,
};

describe("Crispy license access", () => {
  it("allows a valid license and its first HWID binding", () => {
    expect(getLicenseAccessError(activeLicense, "HWID-001", now)).toBeNull();
  });

  it("rejects a deactivated account", () => {
    expect(
      getLicenseAccessError({ ...activeLicense, is_active: false }, "HWID-001", now),
    ).toContain("Conta desativada");
  });

  it("rejects an expired license", () => {
    expect(
      getLicenseAccessError(
        { ...activeLicense, expires_at: "2026-12-20T14:59:59.000Z" },
        "HWID-001",
        now,
      ),
    ).toContain("Licença expirada");
  });

  it("allows a license before its expiration", () => {
    expect(
      getLicenseAccessError(
        { ...activeLicense, expires_at: "2026-12-20T15:00:01.000Z" },
        "HWID-001",
        now,
      ),
    ).toBeNull();
  });

  it("rejects a different HWID after binding", () => {
    expect(
      getLicenseAccessError({ ...activeLicense, hwid: "HWID-001" }, "HWID-002", now),
    ).toContain("HWID não autorizado");
  });

  it("allows the previously bound HWID", () => {
    expect(
      getLicenseAccessError({ ...activeLicense, hwid: "HWID-001" }, "HWID-001", now),
    ).toBeNull();
  });
});
