import { describe, expect, it } from "vitest";

import {
  formatFreeKeyFromDigest,
  isFreeKeyLedgerCode,
  normalizeFreeKeyEmail,
  pickClientIp,
} from "@/lib/free-key-model";
import { freeLicenseKeyCodeForEmail, freePcLockCodeFor } from "@/lib/free-keys.server";

const SECRET = "test-free-key-secret";

describe("Crispy free 1-day key", () => {
  it("normalizes e-mail case and Gmail aliases", () => {
    expect(normalizeFreeKeyEmail("  Kai.Test+crispy@GoogleMail.com ")).toBe("kaitest@gmail.com");
    expect(normalizeFreeKeyEmail("Pessoa+tag@Exemplo.com")).toBe("pessoa+tag@exemplo.com");
  });

  it("derives a valid, stable CRISPY key from the e-mail", () => {
    const key = freeLicenseKeyCodeForEmail("novo@exemplo.com", SECRET);
    expect(key).toMatch(/^CRISPY-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(freeLicenseKeyCodeForEmail("NOVO@exemplo.com", SECRET)).toBe(key);
    expect(freeLicenseKeyCodeForEmail("outro@exemplo.com", SECRET)).not.toBe(key);
    expect(freeLicenseKeyCodeForEmail("novo@exemplo.com", "outro-segredo")).not.toBe(key);
  });

  it("treats Gmail dots and plus-suffix as the same claimant", () => {
    expect(freeLicenseKeyCodeForEmail("kai.teste+1@gmail.com", SECRET)).toBe(
      freeLicenseKeyCodeForEmail("kaiteste@googlemail.com", SECRET),
    );
  });

  it("formats key bodies from digest bytes", () => {
    const digest = Uint8Array.from({ length: 32 }, (_, index) => index);
    expect(formatFreeKeyFromDigest(digest)).toBe("CRISPY-ABCD-EFGH-JKLM");
    expect(() => formatFreeKeyFromDigest(Uint8Array.from([1, 2, 3]))).toThrow();
  });
});

describe("Crispy free key PC lock ledger", () => {
  it("builds a stable FRL PC lock from the browser fingerprint", () => {
    const fingerprint =
      "v1|Win32|pt-BR|pt-BR|8|8|1920x1080x24x24|100|America/Sao_Paulo|0|abcd1234|ef567890";
    const code = freePcLockCodeFor(fingerprint, SECRET);
    expect(code).toBe(freePcLockCodeFor(fingerprint, SECRET));
    expect(code).toMatch(/^FRL-P-[0-9a-f]{32}$/);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
    expect(freePcLockCodeFor("outro-fingerprint", SECRET)).not.toBe(code);
    expect(freePcLockCodeFor(fingerprint, "other-secret")).not.toBe(code);
    expect(() => freePcLockCodeFor("   ", SECRET)).toThrow();
  });

  it("keeps PC lock codes inside the license_keys.code constraint", () => {
    const code = freePcLockCodeFor("v1|Win32|pt-BR|8|1920x1080x24x24|canvas|webgl", SECRET);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
  });

  it("marks FRL ledger codes as internal and normal keys as public", () => {
    const ledger = freePcLockCodeFor("v1|Win32|pt-BR", SECRET);
    expect(isFreeKeyLedgerCode(ledger)).toBe(true);
    expect(isFreeKeyLedgerCode(freeLicenseKeyCodeForEmail("x@y.com", SECRET))).toBe(false);
  });

  it("picks the client IP from edge headers first", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.10",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      "x-real-ip": "203.0.113.11",
    });
    expect(pickClientIp(headers)).toBe("203.0.113.10");
    expect(pickClientIp(new Headers({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }))).toBe(
      "198.51.100.2",
    );
    expect(pickClientIp(new Headers())).toBe("unknown");
  });
});
