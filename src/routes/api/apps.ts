import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "../../lib/db";
import { BUCKET, removeObject } from "../../lib/supabase.server";

interface AppRecord {
  id: string;
  name: string;
  developer: string;
  category: string;
  price: string;
  version: string;
  size: string;
  rating: number;
  ratingCount: number;
  downloads: number;
  iconSrc: string;
  downloadUrl: string;
  apkName: string;
  screenshots: string[];
  tagline: string;
  description: string;
  whatsNew: string;
  tags: string[];
  reviews: unknown[];
}

const CORS_HEADERS = {
  "content-type": "application/json",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization",
};

function extractStoragePath(downloadUrl: string): string | null {
  if (!downloadUrl) return null;
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const idx = downloadUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = downloadUrl.slice(idx + marker.length).split("?")[0];
  return rawPath ? decodeURIComponent(rawPath) : null;
}

function mapRow(row: Record<string, unknown>): AppRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    developer: String(row.developer ?? "Gitz Note"),
    category: String(row.category ?? "Utilities"),
    price: String(row.price ?? "Free"),
    version: String(row.version ?? "1.0.0"),
    size: String(row.size ?? "25 MB"),
    rating: Number(row.rating ?? 5.0),
    ratingCount: Number(row.rating_count ?? 1),
    downloads: Number(row.downloads ?? 0),
    iconSrc: String(row.icon_src ?? ""),
    downloadUrl: String(row.download_url ?? ""),
    apkName: String(row.apk_name ?? ""),
    screenshots: Array.isArray(row.screenshots) ? (row.screenshots as string[]) : [],
    tagline: String(row.tagline ?? ""),
    description: String(row.description ?? ""),
    whatsNew: String(row.whats_new ?? ""),
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    reviews: Array.isArray(row.reviews) ? row.reviews : [],
  };
}

export const Route = createFileRoute("/api/apps")({
  server: {
    handlers: {
      OPTIONS: () => new Response(null, { status: 200, headers: CORS_HEADERS }),

      GET: async () => {
        try {
          const sql = await getSql();
          const rows = await sql<Record<string, unknown>>`
            SELECT * FROM kem_apps ORDER BY created_at DESC
          `;
          return new Response(
            JSON.stringify({ apps: rows.map(mapRow) }),
            { status: 200, headers: CORS_HEADERS },
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : "Database query failed";
          return new Response(
            JSON.stringify({ error: message, apps: [] }),
            { status: 500, headers: CORS_HEADERS },
          );
        }
      },

      POST: async ({ request }) => {
        let body: Partial<AppRecord> | null = null;
        try {
          body = (await request.json()) as Partial<AppRecord>;
        } catch {
          return new Response(
            JSON.stringify({ error: "Invalid JSON body" }),
            { status: 400, headers: CORS_HEADERS },
          );
        }

        if (!body || !body.name || !String(body.name).trim()) {
          return new Response(
            JSON.stringify({ error: "App name is required" }),
            { status: 400, headers: CORS_HEADERS },
          );
        }

        const cleanName = String(body.name).trim();
        const entry: AppRecord = {
          id:
            body.id ||
            `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`,
          name: cleanName,
          developer: String(body.developer || "Gitz Note").trim(),
          category: String(body.category || "Utilities"),
          price: String(body.price || "Free"),
          version: String(body.version || "1.0.0"),
          size: String(body.size || "25 MB"),
          rating: Number(body.rating ?? 5.0),
          ratingCount: Number(body.ratingCount ?? 1),
          downloads: Number(body.downloads ?? 0),
          iconSrc: String(body.iconSrc || ""),
          downloadUrl: String(body.downloadUrl || ""),
          apkName: String(body.apkName || ""),
          screenshots: Array.isArray(body.screenshots) ? body.screenshots : [],
          tagline: String(body.tagline || ""),
          description: String(body.description || body.tagline || ""),
          whatsNew: String(body.whatsNew || ""),
          tags: Array.isArray(body.tags) ? body.tags : [],
          reviews: Array.isArray(body.reviews) ? body.reviews : [],
        };

        try {
          const sql = await getSql();
          await sql`
            INSERT INTO kem_apps (
              id, name, developer, category, price, version, size,
              rating, rating_count, downloads, icon_src, download_url, apk_name,
              screenshots, tagline, description, whats_new, tags, reviews
            ) VALUES (
              ${entry.id}, ${entry.name}, ${entry.developer}, ${entry.category},
              ${entry.price}, ${entry.version}, ${entry.size}, ${entry.rating},
              ${entry.ratingCount}, ${entry.downloads}, ${entry.iconSrc},
              ${entry.downloadUrl}, ${entry.apkName},
              ${JSON.stringify(entry.screenshots)}::jsonb,
              ${entry.tagline}, ${entry.description}, ${entry.whatsNew},
              ${JSON.stringify(entry.tags)}::jsonb,
              ${JSON.stringify(entry.reviews)}::jsonb
            )
            ON CONFLICT (id) DO UPDATE SET
              name = EXCLUDED.name,
              developer = EXCLUDED.developer,
              category = EXCLUDED.category,
              price = EXCLUDED.price,
              version = EXCLUDED.version,
              size = EXCLUDED.size,
              icon_src = EXCLUDED.icon_src,
              download_url = EXCLUDED.download_url,
              apk_name = EXCLUDED.apk_name,
              screenshots = EXCLUDED.screenshots,
              tagline = EXCLUDED.tagline,
              description = EXCLUDED.description,
              whats_new = EXCLUDED.whats_new,
              tags = EXCLUDED.tags
          `;
        } catch (err) {
          const message = err instanceof Error ? err.message : "Could not save app";
          return new Response(
            JSON.stringify({ error: message }),
            { status: 500, headers: CORS_HEADERS },
          );
        }

        return new Response(
          JSON.stringify({ ok: true, app: entry }),
          { status: 201, headers: CORS_HEADERS },
        );
      },

      DELETE: async ({ request }) => {
        let id = "";
        try {
          const body = (await request.json()) as { id?: string };
          id = String(body?.id || "").trim();
        } catch {
          return new Response(JSON.stringify({ error: "Invalid JSON" }), {
            status: 400,
            headers: CORS_HEADERS,
          });
        }
        if (!id) {
          return new Response(JSON.stringify({ error: "id required" }), {
            status: 400,
            headers: CORS_HEADERS,
          });
        }

        try {
          const sql = await getSql();
          const existing = await sql<Record<string, unknown>>`
            SELECT download_url FROM kem_apps WHERE id = ${id}
          `;
          const storagePath = extractStoragePath(String(existing[0]?.download_url ?? ""));
          if (storagePath) {
            await removeObject(storagePath).catch(() => undefined);
          }
          await sql`DELETE FROM kem_apps WHERE id = ${id}`;
        } catch (err) {
          const message = err instanceof Error ? err.message : "Could not delete app";
          return new Response(
            JSON.stringify({ error: message }),
            { status: 500, headers: CORS_HEADERS },
          );
        }

        return new Response(JSON.stringify({ ok: true, id }), {
          status: 200,
          headers: CORS_HEADERS,
        });
      },
    },
  },
});
