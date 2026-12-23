import { beforeAll, describe, expect, it } from "vitest";

import {
  getAuthPublicKey,
  issueAuthToken,
  passwordTag,
  verifyAuthToken,
} from "@/lib/auth-token.server";

const PASSWORD_HASH = "pbkdf2$210000$c2FsdA==$aGFzaA==";

describe("Crispy signed auth tokens", () => {
  beforeAll(() => {
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-role-key-for-auth-token-signing";
  });

  it("issues a P-256 token that verifies with the matching claims", async () => {
    const { token, expiresAt } = await issueAuthToken({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_teste",
      hwid: "c2a6bf6b-569b-4ce1-a18f-f9687f1194ff",
      passwordHash: PASSWORD_HASH,
    });
    expect(expiresAt).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const payload = await verifyAuthToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe("7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d");
    expect(payload?.usr).toBe("cliente_teste");
    expect(payload?.hwid).toBe("c2a6bf6b-569b-4ce1-a18f-f9687f1194ff");
    expect(payload?.prd).toBe("crispy");
    expect(payload?.phv).toBe(passwordTag(PASSWORD_HASH));
  });

  it("rejects an expired token even with a valid signature", async () => {
    const { token } = await issueAuthToken({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_teste",
      hwid: "HWID-1",
      passwordHash: PASSWORD_HASH,
      ttlSeconds: 1,
    });
    const realNow = Date.now;
    const future = realNow() + 5 * 60 * 1000;
    Date.now = () => future;
    try {
      expect(await verifyAuthToken(token)).toBeNull();
    } finally {
      Date.now = realNow;
    }
  });

  it("invalidates the password tag when the password hash changes", () => {
    expect(passwordTag(PASSWORD_HASH)).not.toBe(passwordTag(`${PASSWORD_HASH}2`));
    expect(passwordTag(PASSWORD_HASH)).toMatch(/^[0-9a-f]{32}$/);
  });

  it("rejects tampered payloads and signatures", async () => {
    const { token } = await issueAuthToken({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_teste",
      hwid: "HWID-1",
      passwordHash: PASSWORD_HASH,
    });
    const [payloadPart, signaturePart] = token.split(".");
    expect(await verifyAuthToken(`${payloadPart}x.${signaturePart}`)).toBeNull();
    expect(await verifyAuthToken(`${payloadPart}.${signaturePart?.slice(0, -2)}AA`)).toBeNull();
    expect(await verifyAuthToken("not-a-token")).toBeNull();
  });

  it("supports a custom TTL for long-lived web dashboard sessions", async () => {
    const { token } = await issueAuthToken({
      licenseId: "7d6f7e2c-88b7-4e2a-9f27-3f0e5a1c2b3d",
      username: "cliente_teste",
      hwid: "web-dashboard",
      passwordHash: PASSWORD_HASH,
      ttlSeconds: 3600,
    });
    const payload = await verifyAuthToken(token);
    expect(payload).not.toBeNull();
    expect(payload ? payload.exp - payload.iat : 0).toBe(3600);
    expect(payload?.hwid).toBe("web-dashboard");
  });

  it("exposes a 32-byte public key coordinate pair", async () => {
    const key = await getAuthPublicKey();
    expect(key.x).toMatch(/^[0-9a-f]{64}$/);
    expect(key.y).toMatch(/^[0-9a-f]{64}$/);
  });
});
