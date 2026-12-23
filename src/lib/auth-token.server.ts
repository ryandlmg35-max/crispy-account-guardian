import { sha256 } from "@noble/hashes/sha2.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const G = {
  x: 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
  y: 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n,
};

const SIGNING_CONTEXT_SALT = "crispy-account-guardian/ecdsa-p256/v1";
const TOKEN_TTL_SECONDS = 30 * 60;

type CurvePoint = { x: bigint; y: bigint };

import type { AuthProduct } from "@/lib/games";

export type AuthTokenPayload = {
  sub: string;
  usr: string;
  hwid: string;
  prd: AuthProduct;
  phv: string;
  iat: number;
  exp: number;
  jti: string;
};

type SigningMaterial = {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicX: string;
  publicY: string;
};

let signingMaterialPromise: Promise<SigningMaterial> | undefined;

function mod(value: bigint, modulus: bigint): bigint {
  const result = value % modulus;
  return result >= 0n ? result : result + modulus;
}

function modInverse(value: bigint, modulus: bigint): bigint {
  const newValue = mod(value, modulus);
  if (newValue === 0n) throw new Error("No modular inverse");
  let oldR = modulus;
  let r = newValue;
  let oldT = 0n;
  let t = 1n;
  while (r !== 0n) {
    const quotient = oldR / r;
    [oldR, r] = [r, oldR - quotient * r];
    [oldT, t] = [t, oldT - quotient * t];
  }
  if (oldR !== 1n) throw new Error("No modular inverse");
  return oldT < 0n ? oldT + modulus : oldT;
}

type JacobianPoint = { x: bigint; y: bigint; z: bigint };

const JACOBIAN_INFINITY: JacobianPoint = { x: 0n, y: 1n, z: 0n };

function jacobianDouble(point: JacobianPoint): JacobianPoint {
  if (point.z === 0n || point.y === 0n) return JACOBIAN_INFINITY;
  const yy = mod(point.y * point.y, P);
  const s = mod(4n * point.x * yy, P);
  const zz = mod(point.z * point.z, P);
  const m = mod(3n * mod(point.x - zz, P) * mod(point.x + zz, P), P);
  const x = mod(m * m - 2n * s, P);
  const y = mod(m * mod(s - x, P) - 8n * mod(yy * yy, P), P);
  const z = mod(2n * point.y * point.z, P);
  return { x, y, z };
}

function jacobianAddMixed(point: JacobianPoint, affine: CurvePoint): JacobianPoint {
  if (point.z === 0n) return { x: affine.x, y: affine.y, z: 1n };
  const z1z1 = mod(point.z * point.z, P);
  const u2 = mod(affine.x * z1z1, P);
  const s2 = mod(affine.y * point.z * z1z1, P);
  if (point.x === u2) {
    if (point.y === s2) return jacobianDouble(point);
    return JACOBIAN_INFINITY;
  }
  const h = mod(u2 - point.x, P);
  const hh = mod(h * h, P);
  const i = mod(4n * hh, P);
  const j = mod(h * i, P);
  const r = mod(2n * (s2 - point.y), P);
  const v = mod(point.x * i, P);
  const x = mod(r * r - j - 2n * v, P);
  const y = mod(r * (v - x) - 2n * point.y * j, P);
  const z = mod(2n * point.z * h, P);
  return { x, y, z };
}

function scalarMultiplyBase(scalar: bigint): CurvePoint | null {
  const remaining = mod(scalar, N);
  if (remaining === 0n) return null;
  let result = JACOBIAN_INFINITY;
  const bits = remaining.toString(2);
  for (const bit of bits) {
    result = jacobianDouble(result);
    if (bit === "1") result = jacobianAddMixed(result, G);
  }
  if (result.z === 0n) return null;
  const zInverse = modInverse(result.z, P);
  const zInverse2 = mod(zInverse * zInverse, P);
  return {
    x: mod(result.x * zInverse2, P),
    y: mod(result.y * zInverse2 * zInverse, P),
  };
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return value;
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  let remaining = value;
  for (let index = length - 1; index >= 0; index -= 1) {
    bytes[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  let output = "";
  for (const byte of bytes) output += byte.toString(16).padStart(2, "0");
  return output;
}

/**
 * Impressão digital não secreta do hash de senha atual. Fica dentro do token assinado e é
 * comparada com o banco a cada uso: trocar/resetar a senha invalida todas as sessões antigas.
 */
export function passwordTag(passwordHash: string): string {
  return toHex(sha256(encoder.encode(`crispy-auth-password-v1:${passwordHash}`))).slice(0, 32);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(value.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function deriveSigningMaterial(): Promise<SigningMaterial> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Missing signing secret");
  const baseKey = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, [
    "deriveBits",
  ]);

  let scalar = 0n;
  let point: CurvePoint | null = null;
  for (let counter = 0; counter < 16 && !point; counter += 1) {
    const bits = await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: encoder.encode(SIGNING_CONTEXT_SALT),
        info: encoder.encode(`ecdsa-p256-private/${counter}`),
      },
      baseKey,
      256,
    );
    const candidate = bytesToBigInt(new Uint8Array(bits));
    if (candidate <= 0n || candidate >= N) continue;
    const candidatePoint = scalarMultiplyBase(candidate);
    if (candidatePoint) {
      scalar = candidate;
      point = candidatePoint;
    }
  }
  if (!point) throw new Error("Unable to derive signing key");

  const x = bigIntToBytes(point.x, 32);
  const y = bigIntToBytes(point.y, 32);
  const d = bigIntToBytes(scalar, 32);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: base64UrlEncode(x),
    y: base64UrlEncode(y),
    d: base64UrlEncode(d),
    ext: true,
  };
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
  return { privateKey, publicKey, publicX: toHex(x), publicY: toHex(y) };
}

function getSigningMaterial(): Promise<SigningMaterial> {
  signingMaterialPromise ??= deriveSigningMaterial();
  return signingMaterialPromise;
}

export async function getAuthPublicKey(): Promise<{ x: string; y: string }> {
  const material = await getSigningMaterial();
  return { x: material.publicX, y: material.publicY };
}

export async function issueAuthToken(input: {
  licenseId: string;
  username: string;
  hwid: string;
  passwordHash: string;
  product?: AuthProduct;
  ttlSeconds?: number;
}): Promise<{ token: string; expiresAt: number }> {
  const material = await getSigningMaterial();
  const now = Math.floor(Date.now() / 1000);
  const requestedTtl = input.ttlSeconds ?? TOKEN_TTL_SECONDS;
  const ttlSeconds = Number.isFinite(requestedTtl)
    ? Math.min(Math.max(Math.floor(requestedTtl), 1), 30 * 24 * 60 * 60)
    : TOKEN_TTL_SECONDS;
  const payload: AuthTokenPayload = {
    sub: input.licenseId,
    usr: input.username,
    hwid: input.hwid,
    prd: input.product ?? "crispy",
    phv: passwordTag(input.passwordHash),
    iat: now,
    exp: now + ttlSeconds,
    jti: randomHex(16),
  };
  const payloadPart = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      material.privateKey,
      encoder.encode(payloadPart),
    ),
  );
  if (signature.length !== 64) throw new Error("Unexpected ECDSA signature length");
  return {
    token: `${payloadPart}.${base64UrlEncode(signature)}`,
    expiresAt: payload.exp,
  };
}

export async function verifyAuthToken(token: string): Promise<AuthTokenPayload | null> {
  if (token.length < 32 || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadPart, signaturePart] = parts;
  if (!payloadPart || !signaturePart) return null;
  const signatureBytes = base64UrlDecode(signaturePart);
  if (!signatureBytes || signatureBytes.length !== 64) return null;

  let material: SigningMaterial;
  try {
    material = await getSigningMaterial();
  } catch {
    return null;
  }
  const verified = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    material.publicKey,
    signatureBytes as BufferSource,
    encoder.encode(payloadPart),
  );
  if (!verified) return null;

  const payloadBytes = base64UrlDecode(payloadPart);
  if (!payloadBytes) return null;
  let payload: unknown;
  try {
    payload = JSON.parse(decoder.decode(payloadBytes));
  } catch {
    return null;
  }
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const valid =
    typeof record["sub"] === "string" &&
    record["sub"].length >= 8 &&
    record["sub"].length <= 64 &&
    typeof record["usr"] === "string" &&
    record["usr"].length >= 1 &&
    record["usr"].length <= 64 &&
    typeof record["hwid"] === "string" &&
    record["hwid"].length >= 1 &&
    record["hwid"].length <= 256 &&
    (record["prd"] === "crispy" ||
      record["prd"] === "r6" ||
      record["prd"] === "bloodstrike" ||
      record["prd"] === "valorant") &&
    typeof record["phv"] === "string" &&
    /^[0-9a-f]{16,128}$/.test(record["phv"]) &&
    typeof record["iat"] === "number" &&
    Number.isInteger(record["iat"]) &&
    typeof record["exp"] === "number" &&
    Number.isInteger(record["exp"]) &&
    record["exp"] > record["iat"] &&
    typeof record["jti"] === "string" &&
    record["jti"].length >= 16 &&
    record["jti"].length <= 64;
  if (!valid) return null;
  const typed = record as unknown as AuthTokenPayload;
  if (typed.exp <= Math.floor(Date.now() / 1000)) return null;
  return typed;
}
