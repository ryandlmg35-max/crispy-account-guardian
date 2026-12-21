import { describe, expect, it } from "vitest";

import { formatFreeKeyFromDigest, normalizeFreeKeyEmail } from "@/lib/free-key-model";
import { freeLicenseKeyCodeForEmail } from "@/lib/free-keys.server";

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
