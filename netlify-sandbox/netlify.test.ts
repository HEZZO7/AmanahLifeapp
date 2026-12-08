import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { createDesertGoldHandler, createSandboxHandler, FUNCTION_NAME, LIVE_FUNCTION_NAME, LIVE_PRICE_ID, LIVE_PRODUCT_ID, PRICE_ID, PRODUCT_ID } from "../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { netlifyDelivery, netlifyLiveConfig, netlifySandboxConfig } from "./delivery.ts";
import { plannerOffers, selectPlannerOffer } from "./planner-offers.ts";
import { plannerArchive } from "./planner-archives.mjs";
import { archiveResponse } from "./archive-response.mjs";
import type { OrderStore } from "./delivery.ts";

const origin = "https://stripe-test--tiny-pothos-02385e.netlify.app";
const env = {
  STRIPE_SANDBOX_FULFILLMENT_ENABLED: "true",
  STRIPE_SANDBOX_NETLIFY_ORIGIN: origin,
  STRIPE_SANDBOX_API_KEY: "rk_test_fixture",
  STRIPE_SANDBOX_WEBHOOK_SECRET: "whsec_fixture",
  STRIPE_SANDBOX_RESEND_API_KEY: "re_fixture",
  STRIPE_SANDBOX_FROM_EMAIL: "sender@example.test",
  STRIPE_SANDBOX_RECIPIENT: "buyer@example.test",
};
const configuration = netlifySandboxConfig(env, origin, "tiny-pothos-02385e", false)!;

test("only the configured, unpublished test-site deployment can run the webhook", () => {
  assert.ok(configuration);
  assert.equal(netlifySandboxConfig(env, origin, "amanahlife-store", false), null);
  assert.equal(netlifySandboxConfig(env, origin, "tiny-pothos-02385e", true), null);
  assert.equal(netlifySandboxConfig(env, "https://tiny-pothos-02385e.netlify.app", "tiny-pothos-02385e", false), null);
  assert.equal(netlifySandboxConfig({ ...env, STRIPE_SANDBOX_API_KEY: "sk_live_fixture" }, origin, "tiny-pothos-02385e", false), null);
});

test("simultaneous webhooks reserve one payment and send one link after a write retry", async () => {
  const entries = new Map<string, { data: unknown; etag: string }>();
  let sequence = 0;
  let breakConfirmation = true;
  const store: OrderStore = {
    async read(key) {
      return entries.get(key) ?? null;
    },
    async write(key, data, condition) {
      const previous = entries.get(key);
      if ("onlyIfNew" in condition && previous) return false;
      if ("onlyIfMatch" in condition && previous?.etag !== condition.onlyIfMatch) return false;
      if ("onlyIfMatch" in condition && breakConfirmation) throw new Error("simulated confirmation outage");
      entries.set(key, { data, etag: String(++sequence) });
      return true;
    },
  };
  const downloads = "https://sandbox-files.example.test/fixture";
  const delivery = netlifyDelivery(store, async () => downloads);
  const accepted = new Map<string, { text: string }>();
  const sessionId = "cs_test_first";
  const time = Date.parse("2026-12-04T12:00:00Z");
  const requestApi: typeof fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.hostname === "api.stripe.com") {
      return Response.json({
        id: url.pathname.split("/").at(-1), livemode: false, payment_intent: "pi_sample",
        mode: "payment", status: "complete", payment_status: "paid",
        customer_details: { email: configuration.recipient }, total_details: { amount_discount: 0 },
        line_items: { has_more: false, data: [{
          quantity: 1, price: { id: PRICE_ID, product: PRODUCT_ID, type: "one_time", currency: "usd", unit_amount: 999 },
        }] },
      });
    }
    assert.equal(url.hostname, "api.resend.com");
    const key = new Headers(options?.headers).get("Idempotency-Key")!;
    const email = JSON.parse(String(options?.body));
    if (accepted.has(key)) assert.deepEqual(email, accepted.get(key));
    accepted.set(key, email);
    return Response.json({ id: "fixture" });
  };
  const handler = createSandboxHandler(configuration, delivery, requestApi, () => time);
  const webhook = (id: string) => {
    const body = JSON.stringify({ livemode: false, type: "checkout.session.completed", data: { object: { object: "checkout.session", id } } });
    const timestamp = time / 1000;
    const digest = createHmac("sha256", configuration.webhookSecret).update(`${timestamp}.${body}`).digest("hex");
    return new Request(`${origin}/${FUNCTION_NAME}`, {
      method: "POST", headers: { "Stripe-Signature": `t=${timestamp},v1=${digest}` }, body,
    });
  };
  const first = await Promise.all([handler(webhook(sessionId)), handler(webhook(sessionId))]);
  assert.deepEqual(first.map(response => response.status), [503, 503]);
  assert.equal(accepted.size, 1);
  const [message] = accepted.values();
  const link = message.text.split("\n").at(-1)!;
  assert.equal((await handler(new Request(link))).status, 404);
  breakConfirmation = false;
  assert.equal(await (await handler(webhook(sessionId))).text(), "Delivered");
  assert.equal(await (await handler(webhook(sessionId))).text(), "Already delivered");
  assert.equal((await handler(webhook("cs_test_second"))).status, 503);
  assert.equal(accepted.size, 1);
  assert.equal(entries.size, 2);
  const download = await handler(new Request(link));
  assert.equal(download.status, 302);
  assert.equal(download.headers.get("Location"), downloads);
});

test("private archive rejects unauthorised, expired, malformed, and corrupt chunk requests", async () => {
  const { archiveResponse, ARCHIVE_BASE } = await import("./archive-response.mjs");
  const token = "64fbf813-c79c-40f1-9f30-2fac6c5f11df";
  const now = Date.parse("2026-12-04T12:00:00Z");
  const request = (part: string, id = token) => new Request(`${origin}${ARCHIVE_BASE}/${id}/${part}`);
  const unusedStorage = async () => { throw new Error("Storage must not be read"); };
  const findOrder = async (id: string) => id === token ? { created_at: new Date(now).toISOString() } : null;
  assert.equal((await archiveResponse(request("0", "wrong"), findOrder, unusedStorage, () => now)).status, 404);
  assert.equal((await archiveResponse(request("0", "ab7ffc03-d022-49e9-b085-08efd89311c8"),
    findOrder, unusedStorage, () => now)).status, 404);
  assert.equal((await archiveResponse(request("0"), findOrder, unusedStorage, () => now + 7 * 86400000)).status, 404);
  assert.equal((await archiveResponse(request("6"), findOrder, unusedStorage, () => now)).status, 404);
  const info = await archiveResponse(request("info"), findOrder, unusedStorage, () => now);
  assert.deepEqual(await info.json(), { chunks: 6, bytes: 25104688 });
  assert.equal(info.headers.get("Cache-Control"), "no-store");
  assert.equal((await archiveResponse(request("0"), findOrder, async () => new Uint8Array([1, 2, 3]), () => now)).status, 503);
});

const liveOrigin = "https://fulfillment.example.test";
const liveSiteId = "12345678-1234-1234-1234-123456789abc";
const liveEnv = {
  STRIPE_LIVE_FULFILLMENT_ENABLED: "true",
  STRIPE_LIVE_NETLIFY_ORIGIN: liveOrigin,
  STRIPE_LIVE_NETLIFY_SITE_ID: liveSiteId,
  STRIPE_LIVE_API_KEY: "rk_live_fixture",
  STRIPE_LIVE_WEBHOOK_SECRET: "whsec_live_fixture",
  STRIPE_LIVE_RESEND_API_KEY: "re_fixture",
  STRIPE_LIVE_FROM_EMAIL: "downloads@delivery.amanahlife.com",
  STRIPE_LIVE_DESERT_GOLD_PAYMENT_LINK_ID: "plink_fixture",
};

test("production requires an exact published site, its origin, and Live configuration", () => {
  assert.ok(netlifyLiveConfig(liveEnv, liveOrigin, liveSiteId, true));
  assert.equal(netlifyLiveConfig(liveEnv, liveOrigin, liveSiteId, false), null);
  assert.equal(netlifyLiveConfig(liveEnv, liveOrigin, "unlinked-site", true), null);
  assert.equal(netlifyLiveConfig(liveEnv, origin, liveSiteId, true), null);
  assert.equal(netlifyLiveConfig({ ...liveEnv, STRIPE_LIVE_API_KEY: "rk_test_fixture" }, liveOrigin, liveSiteId, true), null);
  assert.equal(netlifyLiveConfig({ ...liveEnv, STRIPE_LIVE_FULFILLMENT_ENABLED: "false" }, liveOrigin, liveSiteId, true), null);
  assert.equal(netlifyLiveConfig({ ...liveEnv, STRIPE_LIVE_DESERT_GOLD_PAYMENT_LINK_ID: "" }, liveOrigin, liveSiteId, true), null);
});

test("Live sends an expiring download to the verified buyer for the enrolled Payment Link only", async () => {
  const configuration = netlifyLiveConfig(liveEnv, liveOrigin, liveSiteId, true)!;
  const entries = new Map<string, { data: unknown; etag: string }>();
  let sequence = 0;
  const store: OrderStore = {
    async read(key) {
      return entries.get(key) ?? null;
    },
    async write(key, data, condition) {
      const previous = entries.get(key);
      if ("onlyIfNew" in condition && previous) return false;
      if ("onlyIfMatch" in condition && previous?.etag !== condition.onlyIfMatch) return false;
      entries.set(key, { data, etag: String(++sequence) });
      return true;
    },
  };
  const email = "real-buyer-fixture@example.test";
  const delivery = netlifyDelivery(store, async () => `${liveOrigin}/download-desert-gold-live.html`);
  const session = {
    id: "cs_live_fixture", livemode: true, payment_link: configuration.paymentLink,
    payment_intent: "pi_livefixture", mode: "payment", status: "complete", payment_status: "paid",
    customer_details: { email }, total_details: { amount_discount: 0 },
    line_items: { has_more: false, data: [{
      quantity: 1, price: { id: LIVE_PRICE_ID, product: LIVE_PRODUCT_ID, type: "one_time", currency: "usd", unit_amount: 999 },
    }] },
  };
  let reads = 0;
  const sent: Array<{ to: string[]; subject: string; text: string }> = [];
  const requestApi: typeof fetch = async (input, options) => {
    if (new URL(String(input)).hostname === "api.stripe.com") {
      reads++;
      return Response.json(session);
    }
    assert.equal(new URL(String(input)).hostname, "api.resend.com");
    sent.push(JSON.parse(String(options?.body)));
    return Response.json({ id: "fixture" });
  };
  let time = Date.parse("2026-12-07T12:00:00Z");
  const handler = createDesertGoldHandler(configuration, delivery, {
    livemode: true, paymentLink: configuration.paymentLink,
  }, requestApi, () => time);
  const webhook = (livemode: boolean, id: string, secret = configuration.webhookSecret) => {
    const body = JSON.stringify({ livemode, type: "checkout.session.completed", data: { object: { object: "checkout.session", id } } });
    const timestamp = time / 1000;
    const digest = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    return new Request(`${liveOrigin}/${LIVE_FUNCTION_NAME}`, {
      method: "POST", headers: { "Stripe-Signature": `t=${timestamp},v1=${digest}` }, body,
    });
  };

  assert.equal((await handler(webhook(true, session.id, "wrong"))).status, 400);
  assert.equal(await (await handler(webhook(false, "cs_test_fixture"))).text(), "Ignored");
  assert.equal(reads, 0);
  session.payment_link = "plink_other";
  assert.equal(await (await handler(webhook(true, session.id))).text(), "Ignored");
  session.payment_link = configuration.paymentLink;
  session.payment_status = "unpaid";
  assert.equal(await (await handler(webhook(true, session.id))).text(), "Ignored");
  assert.equal(sent.length, 0);

  session.payment_status = "paid";
  assert.equal(await (await handler(webhook(true, session.id))).text(), "Delivered");
  assert.equal(await (await handler(webhook(true, session.id))).text(), "Already delivered");
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [email]);
  assert.equal(sent[0].subject, "AmanahLife Desert Gold download");
  const download = sent[0].text.split("\n").at(-1)!;
  assert.ok(download.startsWith(`${liveOrigin}/${LIVE_FUNCTION_NAME}/download/`));
  assert.equal((await handler(new Request(download))).status, 302);
  time += 7 * 86400000;
  assert.equal((await handler(new Request(download))).status, 404);
});

const extraLinks = {
  STRIPE_LIVE_ROYAL_GREEN_PAYMENT_LINK_ID: "plink_green",
  STRIPE_LIVE_ROYAL_NAVY_PAYMENT_LINK_ID: "plink_navy",
  STRIPE_LIVE_CLEAN_WHITE_PAYMENT_LINK_ID: "plink_white",
  STRIPE_LIVE_COMPLETE_COLLECTION_PAYMENT_LINK_ID: "plink_collection",
};

test("migration Sandbox uses its own payment links and leaves the original Sandbox catalog intact", () => {
  const original = plannerOffers(false, {});
  assert.deepEqual(original.map(({ priceId }) => priceId), [PRICE_ID]);
  const migration = plannerOffers(false, {
    STRIPE_SANDBOX_CATALOG: "migration",
    STRIPE_SANDBOX_ROYAL_GREEN_PAYMENT_LINK_ID: "plink_green",
  });
  assert.equal(migration.length, 1);
  assert.equal(migration[0].priceId, "price_1UiXJzPUjypCRR07E0Z8NrfF");
  assert.ok(selectPlannerOffer(migration, migration[0].priceId, "plink_green"));
  assert.equal(selectPlannerOffer(migration, migration[0].priceId, "plink_other"), undefined);
});

test("a duplicated Live Payment Link cannot select either product", () => {
  const offers = plannerOffers(true, { ...liveEnv, ...extraLinks, STRIPE_LIVE_ROYAL_NAVY_PAYMENT_LINK_ID: "plink_green" });
  assert.equal(selectPlannerOffer(offers, offers.find((offer) => offer.slug === "royal-green")!.priceId, "plink_green"), undefined);
});

for (const offer of plannerOffers(true, { ...liveEnv, ...extraLinks }).slice(1)) {
  test(`Live ${offer.name} verifies its Stripe item and binds the download to its archive`, async () => {
    const configuration = netlifyLiveConfig(liveEnv, liveOrigin, liveSiteId, true)!;
    const offers = plannerOffers(true, { ...liveEnv, ...extraLinks });
    const time = Date.parse("2026-12-08T08:00:00Z");
    const sent: Array<{ subject: string; text: string }> = [];
    const prepared: string[] = [];
    const entries = new Map<string, { data: unknown; etag: string }>();
    let nextEtag = 0;
    let failArchive = true;
    const deliver = netlifyDelivery({
      async read(key) { return entries.get(key) ?? null; },
      async write(key, data, condition) {
        const previous = entries.get(key);
        if ("onlyIfNew" in condition ? previous : previous?.etag !== condition.onlyIfMatch) return false;
        entries.set(key, { data, etag: String(++nextEtag) });
        return true;
      },
    }, async (token, slug) => {
      assert.equal(slug, offer.slug);
      if (token) return `${liveOrigin}/download-desert-gold-live.html#${token}`;
      if (failArchive) throw new Error("Archive not uploaded");
      prepared.push(slug);
      return "";
    });
    const session = {
      id: "cs_live_fixture", livemode: true, payment_link: offer.paymentLink,
      payment_intent: "pi_fixture", mode: "payment", status: "complete", payment_status: "paid",
      customer_details: { email: "buyer@example.test" }, total_details: { amount_discount: 0 },
      line_items: { has_more: false, data: [{
        quantity: 1,
        price: { id: offer.priceId, product: "prod_wrong", type: "one_time", currency: "usd", unit_amount: offer.amount },
      }] },
    };
    const requestApi: typeof fetch = async (input, options) => {
      if (new URL(String(input)).hostname === "api.stripe.com") return Response.json(session);
      assert.equal(new URL(String(input)).hostname, "api.resend.com");
      sent.push(JSON.parse(String(options?.body)));
      return Response.json({ id: "fixture" });
    };
    const handler = createDesertGoldHandler(configuration, deliver, {
      livemode: true, paymentLink: configuration.paymentLink,
      selectOffer: (priceId, paymentLink) => selectPlannerOffer(offers, priceId, paymentLink),
    }, requestApi, () => time);
    const post = () => {
      const body = JSON.stringify({ livemode: true, type: "checkout.session.completed", data: { object: { object: "checkout.session", id: session.id } } });
      const timestamp = time / 1000;
      const digest = createHmac("sha256", configuration.webhookSecret).update(`${timestamp}.${body}`).digest("hex");
      return handler(new Request(`${liveOrigin}/${LIVE_FUNCTION_NAME}`, {
        method: "POST", headers: { "Stripe-Signature": `t=${timestamp},v1=${digest}` }, body,
      }));
    };
    assert.equal(await (await post()).text(), "Ignored");
    const item = session.line_items.data[0];
    item.price.product = offer.productId;
    item.price.unit_amount++;
    assert.equal(await (await post()).text(), "Ignored");
    item.price.unit_amount--;
    assert.equal((await post()).status, 503);
    assert.equal(sent.length, 0);
    assert.equal(entries.size, 0);
    failArchive = false;
    assert.equal(await (await post()).text(), "Delivered");
    assert.equal(await (await post()).text(), "Already delivered");
    assert.deepEqual(prepared, [offer.slug]);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, new RegExp(offer.name));
    const link = sent[0].text.split("\n").at(-1)!;
    const redirect = await handler(new Request(link));
    assert.equal(redirect.status, 302);
    const token = new URL(redirect.headers.get("Location")!).hash.slice(1);
    const archiveBase = `/${LIVE_FUNCTION_NAME}/archive`;
    const chunkReads: string[] = [];
    const getPart = (part: string) => archiveResponse(new Request(`${liveOrigin}${archiveBase}/${token}/${part}`),
      deliver.findDownload, async (key: string) => { chunkReads.push(key); return null; }, () => time, archiveBase);
    const archive = plannerArchive(offer.slug)!;
    const length = archive.chunkHashes.length;
    assert.deepEqual(await (await getPart("info")).json(), {
      chunks: length, bytes: archive.archiveSize, filename: `AmanahLife-${offer.name.replaceAll(" ", "-")}.zip`,
    });
    assert.equal((await getPart(String(length))).status, 404);
    assert.equal((await getPart(String(length - 1))).status, 503);
    assert.deepEqual(chunkReads, [`${archive.archiveSha256}/${length - 1}`]);
  });
}
