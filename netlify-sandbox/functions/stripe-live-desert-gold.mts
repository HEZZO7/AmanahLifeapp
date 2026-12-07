import { getStore } from "@netlify/blobs";
import { createDesertGoldHandler, LIVE_FUNCTION_NAME } from "../../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { netlifyDelivery, netlifyLiveConfig } from "../delivery.ts";
import { chunkHashes, chunkKey } from "../archive.mjs";
import { archiveResponse } from "../archive-response.mjs";

const base = `/${LIVE_FUNCTION_NAME}`;
const archiveBase = `${base}/archive`;
export const config = {
  path: ["/stripe-live-desert-gold", "/stripe-live-desert-gold/healthz",
    "/stripe-live-desert-gold/download/:token", "/stripe-live-desert-gold/archive/:token/:part"],
};

export default async function handler(request: Request, context: {
  site: { id: string };
  deploy: { published: boolean };
}) {
  const { origin, pathname } = new URL(request.url);
  const enabled = netlifyLiveConfig(process.env, origin, context.site.id, context.deploy.published);
  if (!enabled) return new Response("Live fulfillment unavailable", { status: 503 });
  if (!pathname.startsWith(base)) return new Response(null, { status: 404 });

  const blobs = getStore({ name: "amanahlife-desert-gold-live-orders", consistency: "strong" });
  const archive = getStore({ name: "amanahlife-desert-gold-live-archive", consistency: "strong" });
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
    if (token) return `${origin}/download-desert-gold-live.html#${token}`;
    const entries = await Promise.all(chunkHashes.map((_, index) => archive.getMetadata(chunkKey(index))));
    if (entries.some((entry) => !entry)) throw new Error("Live archive missing");
    return "";
  });
  if (pathname.startsWith(`${archiveBase}/`)) {
    try {
      return await archiveResponse(request, delivery.findDownload, (key: string) => archive.get(key, { type: "arrayBuffer" }), Date.now, archiveBase);
    } catch {
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  if (request.method === "GET" && pathname === `${base}/healthz`) {
    try {
      await delivery.signedDownload();
    } catch {
      return new Response("Live archive unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  return createDesertGoldHandler(enabled, delivery, { livemode: true, paymentLink: enabled.paymentLink })(request);
}
