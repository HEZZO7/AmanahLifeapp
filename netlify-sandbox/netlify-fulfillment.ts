import { getStore } from "@netlify/blobs";
import { createDesertGoldHandler } from "../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { archiveStore } from "./archive.mjs";
import { archiveResponse } from "./archive-response.mjs";
import { netlifyDelivery, netlifyLiveConfig, netlifySandboxConfig } from "./delivery.ts";
import { plannerArchive, plannerChunkKey } from "./planner-archives.mjs";
import { plannerOffers, selectPlannerOffer } from "./planner-offers.ts";

type Context = { site: { id: string; name: string }; deploy: { published: boolean } };
const unavailable = () => new Response("Fulfillment unavailable", {
  status: 503, headers: { "Cache-Control": "no-store" },
});

export async function netlifyFulfillment(request: Request, context: Context, livemode: boolean, base: string) {
  const { origin, pathname, searchParams } = new URL(request.url);
  const { site, deploy } = context;
  const live = livemode ? netlifyLiveConfig(process.env, origin, site.id, deploy.published) : null;
  const sandbox = livemode ? null : netlifySandboxConfig(process.env, origin, site.name, deploy.published);
  const enabled = live ?? sandbox;
  if (!enabled) return unavailable();

  const environment = livemode ? "live" : "sandbox";
  // Retain store names for previously issued Gold links.
  const blobs = getStore({ name: `amanahlife-desert-gold-${environment}-orders`, consistency: "strong" });
  const archive = getStore({ name: livemode ? "amanahlife-desert-gold-live-archive" : archiveStore, consistency: "strong" });
  const offers = plannerOffers(livemode, process.env);
  const links = offers.map(({ paymentLink }) => paymentLink).filter(Boolean);
  const archiveBase = `${base}/archive`;

  const delivery = netlifyDelivery({
    read: async (key) => {
      const entry = await blobs.getWithMetadata(key, { type: "json" });
      if (!entry) return null;
      if (!entry.etag) throw new Error("Order ETag is missing");
      return { etag: entry.etag, data: entry.data as unknown };
    },
    write: async (key, data, condition) => (await blobs.setJSON(key, data, condition)).modified,
  }, async (token, slug) => {
    const format = plannerArchive(slug);
    if (!format) throw new Error("Unknown planner archive");
    if (token) return `${origin}/download-desert-gold${livemode ? "-live" : ""}.html#${token}`;
    const entries = await Promise.all(format.chunkHashes.map((_, index) => archive.getMetadata(plannerChunkKey(format, index))));
    if (entries.some((entry) => !entry)) throw new Error("Planner archive missing");
    return "";
  });

  if (pathname.startsWith(`${archiveBase}/`)) {
    try {
      return await archiveResponse(request, delivery.findDownload, (key: string) => archive.get(key, { type: "arrayBuffer" }), Date.now, archiveBase);
    } catch {
      return unavailable();
    }
  }
  if (pathname === `${base}/healthz` && request.method === "GET") {
    const slug = searchParams.get("product") ?? "desert-gold";
    if (new Set(links).size !== links.length || !offers.some((offer) => offer.slug === slug)) return unavailable();
    try {
      await delivery.signedDownload(undefined, slug);
    } catch {
      return unavailable();
    }
  }
  const selectOffer = (priceId: string, paymentLink: string | null) => selectPlannerOffer(offers, priceId, paymentLink);
  const channel = live
    ? { livemode: true as const, paymentLink: live.paymentLink, selectOffer }
    : { livemode: false as const, recipient: sandbox!.recipient, selectOffer };
  return createDesertGoldHandler(enabled, delivery, channel)(request);
}
