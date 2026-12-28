import { createFileRoute } from "@tanstack/react-router";
import { createSignedUpload, BUCKET } from "../../lib/supabase.server";

const CORS = {
  "content-type": "application/json",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization",
};

export const Route = createFileRoute("/api/upload-url")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 200, headers: CORS }),
      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { filename?: string; folder?: string };
          const rawName = String(body.filename || "file.bin").trim();
          if (!rawName) {
            return new Response(JSON.stringify({ error: "filename required" }), {
              status: 400,
              headers: CORS,
            });
          }
          const safe = rawName
            .replace(/[^a-zA-Z0-9._-]+/g, "-")
            .replace(/-+/g, "-")
            .slice(0, 120);
          const folder = body.folder === "screenshots" ? "screenshots" : "apks";
          const path = `${folder}/${Date.now()}-${safe}`;
          const signed = await createSignedUpload(path);
          return new Response(
            JSON.stringify({
              ok: true,
              bucket: BUCKET,
              path: signed.path,
              signedUrl: signed.signedUrl,
              publicUrl: signed.publicUrl,
              token: signed.token,
            }),
            { status: 200, headers: CORS },
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : "Upload URL failed";
          return new Response(JSON.stringify({ error: message }), {
            status: 500,
            headers: CORS,
          });
        }
      },
    },
  },
});
