import { createMiddleware } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    if (typeof window === "undefined") return next({ headers: {} });

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const accessToken = session?.access_token;

    return next({
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  },
);
