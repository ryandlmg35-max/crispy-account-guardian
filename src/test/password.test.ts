import { describe, expect, it } from "vitest";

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
});
