import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

import { hashPassword, verifyPassword } from "@/lib/password.server";

describe("license password hashing", () => {
  it("verifies the correct password without storing it in plain text", async () => {
    const stored = await hashPassword("senha-segura");
    expect(stored.startsWith("pbkdf2_sha256$")).toBe(true);
    expect(stored).not.toContain("senha-segura");
    await expect(verifyPassword("senha-segura", stored)).resolves.toBe(true);
  });

  it("rejects a wrong password and malformed hashes", async () => {
    const stored = await hashPassword("senha-segura");
    await expect(verifyPassword("outra-senha", stored)).resolves.toBe(false);
    await expect(verifyPassword("senha-segura", "invalido")).resolves.toBe(false);
  });

  it("creates and verifies hashes when Worker Web Crypto rejects high iteration counts", async () => {
    const deriveBits = vi
      .spyOn(crypto.subtle, "deriveBits")
      .mockRejectedValue(
        new Error("Pbkdf2 failed: iteration counts above 100000 are not supported"),
      );
    try {
      const stored = await hashPassword("senha-teste-exclusiva");
      expect(stored.startsWith("pbkdf2_sha256$210000$")).toBe(true);
      await expect(verifyPassword("senha-teste-exclusiva", stored)).resolves.toBe(true);
      await expect(verifyPassword("senha-errada", stored)).resolves.toBe(false);
      expect(deriveBits).not.toHaveBeenCalled();
    } finally {
      deriveBits.mockRestore();
    }
  });

  it("remains compatible with existing PBKDF2-SHA256 hashes", async () => {
    const salt = Buffer.from("test-salt-16byte");
    const hash = pbkdf2Sync("senha-anterior", salt, 210_000, 32, "sha256");
    const stored = `pbkdf2_sha256$210000$${salt.toString("base64")}$${hash.toString("base64")}`;
    await expect(verifyPassword("senha-anterior", stored)).resolves.toBe(true);
    await expect(verifyPassword("senha-incorreta", stored)).resolves.toBe(false);
  });
});
