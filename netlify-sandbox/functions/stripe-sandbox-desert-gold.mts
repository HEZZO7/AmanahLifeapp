import { getStore } from "@netlify/blobs";
import { createSandboxHandler, FUNCTION_NAME } from "../../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { netlifyDelivery, netlifySandboxConfig } from "../delivery.ts";
import { archiveStore, chunkHashes, chunkKey } from "../archive.mjs";
import { ARCHIVE_BASE, archiveResponse } from "../archive-response.mjs";

const base = `/${FUNCTION_NAME}`;
export const config = {
  path: ["/stripe-sandbox-desert-gold", "/stripe-sandbox-desert-gold/healthz",
    "/stripe-sandbox-desert-gold/download/:token", "/stripe-sandbox-desert-gold/archive/:token/:part"],
};

export default async function handler(request: Request, context: {
  site: { name: string };
  deploy: { published: boolean };
}) {
  const { origin, pathname } = new URL(request.url);
  const enabled = netlifySandboxConfig(process.env, origin, context.site.name, context.deploy.published);
  if (!enabled) return new Response("Sandbox fulfillment unavailable", { status: 503 });
  if (!pathname.startsWith(base)) return new Response(null, { status: 404 });

  const blobs = getStore({ name: "amanahlife-desert-gold-sandbox-orders", consistency: "strong" });
  const archive = getStore({ name: archiveStore, consistency: "strong" });
  const store = {
    read: async (key: string) => {
      const entry = await blobs.getWithMetadata(key, { type: "json" });
      if (!entry) return null;
      if (!entry.etag) throw new Error("Order ETag is missing");
      return { etag: entry.etag, data: entry.data as unknown };
    },
    write: async (key: string, data: unknown, condition: { onlyIfNew: true } | { onlyIfMatch: string }) =>
      (await blobs.setJSON(key, data, condition)).modified,
  };
  const delivery = netlifyDelivery(store, async (token) => {
    if (token) return `${origin}/download-desert-gold.html#${token}`;
    const entries = await Promise.all(chunkHashes.map((_, index) => archive.getMetadata(chunkKey(index))));
    if (entries.some((entry) => !entry)) throw new Error("Sandbox archive missing");
    return "";
  });
  if (pathname.startsWith(`${ARCHIVE_BASE}/`)) {
    try {
      return await archiveResponse(request, delivery.findDownload, (key: string) => archive.get(key, { type: "arrayBuffer" }));
    } catch {
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  if (request.method === "GET" && pathname === `${base}/healthz`) {
    try {
      await delivery.signedDownload();
    } catch {
      return new Response("Sandbox archive unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  return createSandboxHandler(enabled, delivery)(request);
}
