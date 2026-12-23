import { describe, expect, it } from "vitest";

import {
  formatFreeKeyFromDigest,
  freeKeyDurationHoursForGame,
  freeKeyDurationLabelForGame,
  freeKeyPrefixForGame,
  isFreeKeyLedgerCode,
  isThreeHourFreeKeyCode,
  keyDurationHours,
  normalizeFreeKeyEmail,
  pickClientIp,
} from "@/lib/free-key-model";
import {
  freeEmailLockCodeFor,
  freeLicenseKeyCodeForEmail,
  freePcLockCodeFor,
} from "@/lib/free-keys.server";

const SECRET = "test-free-key-secret";

describe("Crispy free key (CS2 1 day, R6/BloodStrike 3 hours)", () => {
  it("normalizes e-mail case and Gmail aliases", () => {
    expect(normalizeFreeKeyEmail("  Kai.Test+crispy@GoogleMail.com ")).toBe("kaitest@gmail.com");
    expect(normalizeFreeKeyEmail("Pessoa+tag@Exemplo.com")).toBe("pessoa+tag@exemplo.com");
  });

  it("derives a valid, stable CRISPY key from the e-mail for CS2", () => {
    const key = freeLicenseKeyCodeForEmail("novo@exemplo.com", "cs2", SECRET);
    expect(key).toMatch(/^CRISPY-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(freeLicenseKeyCodeForEmail("NOVO@exemplo.com", "cs2", SECRET)).toBe(key);
    expect(freeLicenseKeyCodeForEmail("outro@exemplo.com", "cs2", SECRET)).not.toBe(key);
    expect(freeLicenseKeyCodeForEmail("novo@exemplo.com", "cs2", "outro-segredo")).not.toBe(key);
  });

  it("derives R6H and BSH keys for the 3-hour games", () => {
    const r6 = freeLicenseKeyCodeForEmail("novo@exemplo.com", "r6", SECRET);
    const bs = freeLicenseKeyCodeForEmail("novo@exemplo.com", "bloodstrike", SECRET);
    expect(r6).toMatch(/^R6H-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(bs).toMatch(/^BSH-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(r6).not.toBe(bs);
    expect(isThreeHourFreeKeyCode(r6)).toBe(true);
    expect(isThreeHourFreeKeyCode(bs)).toBe(true);
    expect(isThreeHourFreeKeyCode("CRISPY-ABCD-EFGH-JKLM")).toBe(false);
    expect(freeKeyPrefixForGame("cs2")).toBe("CRISPY");
    expect(freeKeyPrefixForGame("r6")).toBe("R6H");
    expect(freeKeyPrefixForGame("bloodstrike")).toBe("BSH");
  });

  it("maps free durations: CS2 24h and other games 3h", () => {
    expect(freeKeyDurationHoursForGame("cs2")).toBe(24);
    expect(freeKeyDurationHoursForGame("r6")).toBe(3);
    expect(freeKeyDurationHoursForGame("bloodstrike")).toBe(3);
    expect(freeKeyDurationLabelForGame("cs2")).toBe("1 dia");
    expect(freeKeyDurationLabelForGame("r6")).toBe("3 horas");
    expect(keyDurationHours("R6H-ABCD-EFGH-JKLM", 1)).toBe(3);
    expect(keyDurationHours("BSH-ABCD-EFGH-JKLM", 1)).toBe(3);
    expect(keyDurationHours("CRISPY-ABCD-EFGH-JKLM", 1)).toBe(24);
    expect(keyDurationHours("R6-ABCD-EFGH-JKLM", 7)).toBe(168);
  });

  it("treats Gmail dots and plus-suffix as the same claimant", () => {
    expect(freeLicenseKeyCodeForEmail("kai.teste+1@gmail.com", "cs2", SECRET)).toBe(
      freeLicenseKeyCodeForEmail("kaiteste@googlemail.com", "cs2", SECRET),
    );
  });

  it("formats key bodies from digest bytes", () => {
    const digest = Uint8Array.from({ length: 32 }, (_, index) => index);
    expect(formatFreeKeyFromDigest(digest)).toBe("CRISPY-ABCD-EFGH-JKLM");
    expect(formatFreeKeyFromDigest(digest, "R6H")).toBe("R6H-ABCD-EFGH-JKLM");
    expect(formatFreeKeyFromDigest(digest, "BSH")).toBe("BSH-ABCD-EFGH-JKLM");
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

  it("builds a stable FRL email lock across all games", () => {
    const code = freeEmailLockCodeFor("Novo@Exemplo.com", SECRET);
    expect(code).toBe(freeEmailLockCodeFor("novo@exemplo.com", SECRET));
    expect(code).toMatch(/^FRL-E-[0-9a-f]{32}$/);
    expect(isFreeKeyLedgerCode(code)).toBe(true);
    expect(freeEmailLockCodeFor("outro@exemplo.com", SECRET)).not.toBe(code);
  });

  it("keeps PC lock codes inside the license_keys.code constraint", () => {
    const code = freePcLockCodeFor("v1|Win32|pt-BR|8|1920x1080x24x24|canvas|webgl", SECRET);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
  });

  it("marks FRL ledger codes as internal and normal keys as public", () => {
    const ledger = freePcLockCodeFor("v1|Win32|pt-BR", SECRET);
    expect(isFreeKeyLedgerCode(ledger)).toBe(true);
    expect(isFreeKeyLedgerCode(freeLicenseKeyCodeForEmail("x@y.com", "cs2", SECRET))).toBe(false);
    expect(isFreeKeyLedgerCode(freeLicenseKeyCodeForEmail("x@y.com", "r6", SECRET))).toBe(false);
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
