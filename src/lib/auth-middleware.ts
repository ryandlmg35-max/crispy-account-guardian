import { createMiddleware } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

import { supabase } from "@/integrations/supabase/client";

export const attachSupabaseAuth = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const accessToken = session?.access_token;

    return next({
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
  })
  .server(async ({ next }) => {
    const authorization = getRequestHeader("authorization");
    const accessToken = authorization?.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length)
      : undefined;

    if (!accessToken) {
      return next({ context: { auth: null } });
    }

    const { createAuthenticatedSupabase } = await import("./supabase.server");
    const authenticatedSupabase = createAuthenticatedSupabase(accessToken);
    const { data, error } = await authenticatedSupabase.auth.getUser(accessToken);

    if (error || !data.user) {
      return next({ context: { auth: null } });
    }

    return next({
      context: {
        auth: { supabase: authenticatedSupabase, user: data.user },
      },
    });
  });

export const requireSupabaseAdmin = createMiddleware({ type: "function" })
  .middleware([attachSupabaseAuth])
  .server(async ({ next, context }) => {
    if (!context.auth) throw new Error("UNAUTHORIZED");

    const { data: isAdmin, error } = await context.auth.supabase.rpc("has_role", {
      _user_id: context.auth.user.id,
      _role: "admin",
    });

    if (error || !isAdmin) throw new Error("FORBIDDEN");

    return next({
      context: {
        supabase: context.auth.supabase,
        adminUser: context.auth.user,
      },
    });
  });
