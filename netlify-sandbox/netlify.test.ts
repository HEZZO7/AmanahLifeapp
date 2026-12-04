import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { createSandboxHandler, FUNCTION_NAME, PRICE_ID, PRODUCT_ID } from "../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { netlifyDelivery, netlifySandboxConfig } from "./delivery.ts";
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
  R2_SANDBOX_ACCOUNT_ID: "a".repeat(32),
  R2_SANDBOX_BUCKET: "test-assets",
  R2_SANDBOX_ACCESS_KEY_ID: "fixture-id",
  R2_SANDBOX_SECRET_ACCESS_KEY: "fixture-secret",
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
