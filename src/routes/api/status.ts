import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/status")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          JSON.stringify({
            name: "Asaph Server",
            ok: true,
            live: true,
          }),
          {
            headers: {
              "content-type": "application/json",
              "cache-control": "no-store",
              "access-control-allow-origin": "*",
            },
          },
        ),
    },
  },
});
