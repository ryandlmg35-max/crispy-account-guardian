import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

function requiredEnv(names: string[]): string {
  for (const name of names) {
    const value = process.env[name];
    if (value) return value;
  }
  throw new Error("Backend configuration is unavailable.");
}

export function createAuthenticatedSupabase(accessToken: string) {
  const url = requiredEnv(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
  const publishableKey = requiredEnv([
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
  ]);

  return createClient<Database>(url, publishableKey, {
    global: {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createSupabaseAdmin() {
  const url = requiredEnv(["SUPABASE_URL", "VITE_SUPABASE_URL"]);
  const serviceRoleKey = requiredEnv(["SUPABASE_SERVICE_ROLE_KEY"]);

  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
