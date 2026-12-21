import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

import {
  formatFreeKeyFromDigest,
  FREE_KEY_DURATION_DAYS,
  normalizeFreeKeyEmail,
  type FreeKeyClaimResult,
} from "./free-key-model";
import { licenseKeysTable } from "./license-keys.server";

const encoder = new TextEncoder();
const FREE_KEY_DOMAIN = "crispy-free-key-v1";

function freeKeySecret(): string {
  const secret = process.env["FREE_KEY_SECRET"] ?? process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("FREE_KEY_SECRET_MISSING");
  return secret;
}

// O código é derivado do e-mail normalizado. O UNIQUE de license_keys.code
// garante um único resgate por e-mail sem precisar alterar o schema.
export function freeLicenseKeyCodeForEmail(
  email: string,
  secret: string = freeKeySecret(),
): string {
  const normalized = normalizeFreeKeyEmail(email);
  const digest = hmac(
    sha256,
    encoder.encode(secret),
    encoder.encode(`${FREE_KEY_DOMAIN}:${normalized}`),
  );
  return formatFreeKeyFromDigest(digest);
}

export async function claimFreeLicenseKeyForEmail(rawEmail: string): Promise<FreeKeyClaimResult> {
  let code: string;
  try {
    code = freeLicenseKeyCodeForEmail(rawEmail);
  } catch {
    return { ok: false, message: "Serviço temporariamente indisponível." };
  }

  const { data, error } = await licenseKeysTable<{ code: string }>()
    .insert({
      code,
      duration_days: FREE_KEY_DURATION_DAYS,
      expires_at: null,
    })
    .select("code")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { ok: false, message: "Este e-mail já resgatou uma key gratuita." };
    }
    return { ok: false, message: "Não foi possível liberar a key grátis agora. Tente novamente." };
  }

  return { ok: true, key: data?.code ?? code, durationDays: FREE_KEY_DURATION_DAYS };
}
