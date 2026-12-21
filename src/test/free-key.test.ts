import { describe, expect, it } from "vitest";

import {
  dailyLedgerPrefix,
  dailyLedgerSlotCode,
  formatFreeKeyFromDigest,
  isFreeKeyLedgerCode,
  normalizeFreeKeyEmail,
  parseDailyLimit,
  pickClientIp,
  utcDayKey,
} from "@/lib/free-key-model";
import {
  freeDeviceLockCodeFor,
  freeKeyIpHash,
  freeLicenseKeyCodeForEmail,
} from "@/lib/free-keys.server";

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

describe("Crispy free key anti-abuse ledger", () => {
  it("builds a valid FRL PC lock unique per device and fingerprint", () => {
    const code = freeDeviceLockCodeFor("device-12345678", "Win|pt-BR|1920x1080", SECRET);
    expect(code).toBe(freeDeviceLockCodeFor("device-12345678", "Win|pt-BR|1920x1080", SECRET));
    expect(code).toMatch(/^FRL-P-[0-9a-f]{24}$/);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
    expect(freeDeviceLockCodeFor("outro-device-123", "Win|pt-BR|1920x1080", SECRET)).not.toBe(code);
    expect(freeDeviceLockCodeFor("device-12345678", "Win|en-US|1920x1080", SECRET)).not.toBe(code);
    expect(freeDeviceLockCodeFor("device-12345678", "Win|pt-BR|1920x1080", "other")).not.toBe(code);
  });

  it("hashes IPs deterministically and separately from device locks", () => {
    const hash = freeKeyIpHash("203.0.113.7", SECRET);
    expect(hash).toMatch(/^[0-9a-f]{16}$/);
    expect(freeKeyIpHash(" 203.0.113.7 ", SECRET)).toBe(hash);
    expect(freeKeyIpHash("203.0.113.8", SECRET)).not.toBe(hash);
    expect(freeKeyIpHash("203.0.113.7", "other")).not.toBe(hash);
  });

  it("builds daily global and per-IP ledger codes within DB length limits", () => {
    const day = utcDayKey(new Date("2026-12-21T23:59:59.000Z"));
    expect(day).toBe("20261221");
    expect(utcDayKey(new Date("2027-01-01T00:00:00.000Z"))).toBe("20270101");

    const globalPrefix = dailyLedgerPrefix("G", day);
    expect(globalPrefix).toBe("FRL-G-20261221-");
    const globalCode = dailyLedgerSlotCode(globalPrefix, 7);
    expect(globalCode).toBe("FRL-G-20261221-007");
    expect(isFreeKeyLedgerCode(globalCode)).toBe(true);
    expect(isFreeKeyLedgerCode(freeLicenseKeyCodeForEmail("x@y.com", SECRET))).toBe(false);

    const ipPrefix = dailyLedgerPrefix("I", day, "0123456789abcdef");
    const ipCode = dailyLedgerSlotCode(ipPrefix, 42);
    expect(ipCode).toBe("FRL-I-20261221-0123456789abcdef-042");
    expect(ipCode.length).toBeGreaterThanOrEqual(8);
    expect(ipCode.length).toBeLessThanOrEqual(64);
    expect(() => dailyLedgerPrefix("I", day)).toThrow();
    expect(() => dailyLedgerSlotCode(globalPrefix, 0)).toThrow();
  });

  it("reads daily limits from env with fallback and clamp", () => {
    expect(parseDailyLimit(undefined, 2, 50)).toBe(2);
    expect(parseDailyLimit("", 100, 1000)).toBe(100);
    expect(parseDailyLimit("0", 2, 50)).toBe(2);
    expect(parseDailyLimit("abc", 2, 50)).toBe(2);
    expect(parseDailyLimit("5", 2, 50)).toBe(5);
    expect(parseDailyLimit("9999", 100, 1000)).toBe(1000);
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

  it("keeps free keys inside the license_keys.code constraint", () => {
    const code = freeLicenseKeyCodeForEmail("novo@exemplo.com", SECRET);
    expect(code.length).toBeGreaterThanOrEqual(8);
    expect(code.length).toBeLessThanOrEqual(64);
  });
});
