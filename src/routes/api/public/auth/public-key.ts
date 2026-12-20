import { createFileRoute } from "@tanstack/react-router";

import { getAuthPublicKey } from "@/lib/auth-token.server";
import { publicCorsHeaders, publicJson } from "@/lib/public-auth.server";

export const Route = createFileRoute("/api/public/auth/public-key")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 204, headers: publicCorsHeaders }),
      GET: async () => {
        try {
          const { x, y } = await getAuthPublicKey();
          return publicJson({ success: true, algorithm: "ECDSA_P256_SHA256", x, y });
        } catch {
          return publicJson({ success: false, message: "Chave indisponível." }, 503);
        }
      },
    },
  },
});
