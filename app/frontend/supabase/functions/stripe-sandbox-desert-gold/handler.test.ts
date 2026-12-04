import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { createHandler, FUNCTION_NAME, PRICE_ID, PRODUCT_ID, readConfig } from "./handler.ts";
import type { Config } from "./handler.ts";

const NOW = Date.parse("2026-12-04T12:00:00Z");
const config: Config = {
  origin: "https://isolatedsandbox.supabase.co",
  serviceKey: "fixture-service-key",
  stripeKey: "rk_test_fixture",
  webhookSecret: "whsec_fixture",
  resendKey: "re_fixture",
  sender: "test@example.com",
  recipient: "buyer@example.com",
};
const endpoint = `${config.origin}/functions/v1/${FUNCTION_NAME}`;
const sessionId = "cs_test_checkout001";
const event = {
  livemode: false,
  type: "checkout.session.completed",
  data: { object: { object: "checkout.session", id: sessionId } },
};

function sign(body: string, epoch = NOW / 1000) {
  const signature = createHmac("sha256", config.webhookSecret).update(`${epoch}.${body}`).digest("hex");
  return `t=${epoch},v1=${signature}`;
}

function webhook(body = JSON.stringify(event), signature = sign(body)) {
  return new Request(endpoint, { method: "POST", body, headers: { "Stripe-Signature": signature } });
}

interface MockOrder {
  checkout_session_id: string;
  token: string;
  created_at: string;
  sent_at: string | null;
  email_payload: { text: string };
}

function fixture() {
  const paidSession = {
    id: sessionId,
    mode: "payment",
    livemode: false,
    status: "complete",
    payment_status: "paid",
    payment_intent: "pi_sandboxPayment",
    customer_details: { email: config.recipient },
    total_details: { amount_discount: 0 },
    line_items: { has_more: false, data: [{
      quantity: 1,
      price: { id: PRICE_ID, product: PRODUCT_ID, unit_amount: 999, currency: "usd", type: "one_time" },
    }] },
    currency: "usd",
    presentment_details: { presentment_currency: "qar", presentment_amount: 3787 },
  };
  const state = {
    time: NOW,
    order: null as MockOrder | null,
    stripeReads: 0,
    emailRequests: 0,
    privateBucket: true,
    badStorageUrl: false,
    failStorage: false,
    failStripe: false,
    failPatch: false,
    failEmailOnce: false,
    sent: new Map<string, string>(),
  };
  const requestApi: typeof fetch = async (input, options) => {
    const url = new URL(String(input));
    if (url.origin === "https://api.stripe.com") {
      state.stripeReads++;
      assert.equal(url.pathname, `/v1/checkout/sessions/${sessionId}`);
      assert.equal(url.searchParams.get("expand[]"), "line_items");
      assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer rk_test_fixture");
      return state.failStripe ? new Response(null, { status: 500 }) : Response.json(paidSession);
    }
    if (url.origin === "https://api.resend.com") {
      state.emailRequests++;
      if (state.failEmailOnce) {
        state.failEmailOnce = false;
        return new Response(null, { status: 429 });
      }
      const key = new Headers(options?.headers).get("Idempotency-Key")!;
      assert.equal(key, `amanahlife/desert-gold/${sessionId}`);
      const body = String(options?.body);
      assert.deepEqual(JSON.parse(body).to, [config.recipient]);
      assert.equal(JSON.parse(body).text, state.order?.email_payload.text);
      const previous = state.sent.get(key);
      if (previous) assert.equal(previous, body);
      state.sent.set(key, body);
      return Response.json({ id: "accepted-message" });
    }
    assert.equal(url.origin, config.origin);
    if (url.pathname.includes("/bucket/")) return Response.json({ public: !state.privateBucket });
    if (url.pathname.includes("/object/sign/")) {
      if (state.failStorage) return new Response(null, { status: 404 });
      return Response.json({
        signedURL: state.badStorageUrl ? "https://example.com/file" :
          `/object/sign/stripe-sandbox-fulfillment/AmanahLife-Desert-Gold.zip?token=fixture`,
      });
    }
    assert.match(url.pathname, /\/rest\/v1\/stripe_sandbox_desert_gold_orders$/);
    if (options?.method === "POST") {
      if (state.order) return Response.json([]);
      state.order = { ...JSON.parse(String(options.body)), created_at: new Date(NOW).toISOString(), sent_at: null };
      return Response.json([state.order]);
    }
    if (options?.method === "PATCH") {
      if (state.failPatch) return new Response(null, { status: 500 });
      assert.ok(state.order);
      state.order.sent_at ??= JSON.parse(String(options.body)).sent_at;
      return Response.json([state.order]);
    }
    const token = url.searchParams.get("token");
    if (token && token !== `eq.${state.order?.token}`) return Response.json([]);
    return Response.json(state.order ? [state.order] : []);
  };
  return { state, paidSession, handle: createHandler(config, requestApi, () => state.time) };
}

test("configuration fails closed on disabled mode, Live keys and the existing AmanahLife project", () => {
  const env: Record<string, string> = {
    STRIPE_SANDBOX_FULFILLMENT_ENABLED: "true",
    STRIPE_SANDBOX_SUPABASE_ORIGIN: config.origin,
    SUPABASE_URL: config.origin,
    SUPABASE_SERVICE_ROLE_KEY: config.serviceKey,
    STRIPE_SANDBOX_API_KEY: config.stripeKey,
    STRIPE_SANDBOX_WEBHOOK_SECRET: config.webhookSecret,
    STRIPE_SANDBOX_RESEND_API_KEY: config.resendKey,
    STRIPE_SANDBOX_FROM_EMAIL: config.sender,
    STRIPE_SANDBOX_RECIPIENT: config.recipient,
  };
  assert.deepEqual(readConfig((key) => env[key]), config);
  for (const [key, value] of Object.entries({
    STRIPE_SANDBOX_FULFILLMENT_ENABLED: "false",
    STRIPE_SANDBOX_API_KEY: "sk_live_fixture",
    STRIPE_SANDBOX_WEBHOOK_SECRET: "",
    SUPABASE_URL: "https://different.supabase.co",
  })) {
    assert.equal(readConfig((name) => name === key ? value : env[name]), null);
  }
  const existing = "https://nyhsnvjdgifphwkqzwel.supabase.co";
  assert.equal(readConfig((name) => name.endsWith("ORIGIN") || name === "SUPABASE_URL" ? existing : env[name]), null);
});

test("HTTPS route responds to a readiness probe and unsigned POST is rejected", async () => {
  const { handle, state } = fixture();
  assert.equal((await handle(new Request(`${endpoint}/healthz`))).status, 200);
  assert.equal((await handle(new Request(endpoint, { method: "POST" }))).status, 400);
  assert.equal(state.stripeReads, 0);
});

test("rejects forged, modified, stale and future signatures without external reads", async () => {
  const { handle, state } = fixture();
  const original = JSON.stringify(event);
  for (const request of [
    webhook(original, `t=${NOW / 1000},v1=${"0".repeat(64)}`),
    webhook(original + "\n", sign(original)),
    webhook(original, sign(original, NOW / 1000 - 301)),
    webhook(original, sign(original, NOW / 1000 + 301)),
    webhook(original, `t=${NOW / 1000},${sign(original)}`),
    webhook("{"),
  ]) assert.equal((await handle(request)).status, 400);
  assert.equal(state.stripeReads, 0);
});

test("rejects oversized body before checkout lookup", async () => {
  const { handle, state } = fixture();
  assert.equal((await handle(webhook("a".repeat(131073)))).status, 413);
  assert.equal(state.stripeReads, 0);
});

for (const [name, change] of Object.entries({
  "Live event": { livemode: true },
  "unrelated event": { type: "payment_intent.succeeded" },
  "Live session ID": { data: { object: { object: "checkout.session", id: "cs_live_wrong" } } },
})) {
  test(`ignores ${name} without external reads`, async () => {
    const { handle, state } = fixture();
    assert.equal((await handle(webhook(JSON.stringify({ ...event, ...change })))).status, 200);
    assert.equal(state.stripeReads, 0);
  });
}

type Session = ReturnType<typeof fixture>["paidSession"];
const mismatches: Array<[string, (session: Session) => void]> = [
  ["unpaid", (session) => { session.payment_status = "unpaid"; }],
  ["incomplete", (session) => { session.status = "open"; }],
  ["Live API response", (session) => { session.livemode = true; }],
  ["wrong session ID", (session) => { session.id = "cs_test_other"; }],
  ["wrong product", (session) => { session.line_items.data[0].price.product = "prod_wrong"; }],
  ["wrong price ID", (session) => { session.line_items.data[0].price.id = "price_wrong"; }],
  ["wrong price amount", (session) => { session.line_items.data[0].price.unit_amount = 1000; }],
  ["wrong price currency", (session) => { session.line_items.data[0].price.currency = "qar"; }],
  ["recurring price", (session) => { session.line_items.data[0].price.type = "recurring"; }],
  ["wrong quantity", (session) => { session.line_items.data[0].quantity = 2; }],
  ["multiple items", (session) => { session.line_items.data.push(session.line_items.data[0]); }],
  ["paginated items", (session) => { session.line_items.has_more = true; }],
  ["discounted order", (session) => { session.total_details.amount_discount = 100; }],
  ["unexpected recipient", (session) => { session.customer_details.email = "other@example.com"; }],
  ["missing payment intent", (session) => { session.payment_intent = ""; }],
];
for (const [name, change] of mismatches) {
  test(`does not deliver a ${name} checkout`, async () => {
    const { paidSession, handle, state } = fixture();
    change(paidSession);
    assert.equal(await (await handle(webhook())).text(), "Ignored");
    assert.equal(state.order, null);
    assert.equal(state.emailRequests, 0);
  });
}

test("handles delayed settlement and concurrent retries with one email and a private expiring redirect", async () => {
  const { paidSession, handle, state } = fixture();
  paidSession.payment_status = "unpaid";
  assert.equal(await (await handle(webhook())).text(), "Ignored");
  paidSession.payment_status = "paid";
  const body = JSON.stringify({ ...event, type: "checkout.session.async_payment_succeeded" });
  const responses = await Promise.all([
    handle(webhook(body, `${sign(body)},v1=${"0".repeat(64)}`)), handle(webhook(body)),
  ]);
  assert.ok(responses.every((response) => response.ok));
  assert.equal(state.sent.size, 1);
  assert.equal(await (await handle(webhook())).text(), "Already delivered");
  assert.ok(state.order?.sent_at);
  const path = `${endpoint}/download/${state.order.token}`;
  assert.ok(state.order.email_payload.text.includes(path));
  const signed = await handle(new Request(path));
  assert.equal(signed.status, 302);
  assert.equal(signed.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(signed.headers.get("Cache-Control"), "no-store");
  assert.match(signed.headers.get("Location")!, /^https:\/\/isolatedsandbox\.supabase\.co\/storage\/v1\/object\/sign\//);
  for (const token of ["invalid", "64fbf813-c79c-40f1-9f30-2fac6c5f11df"]) {
    assert.equal((await handle(new Request(`${endpoint}/download/${token}`))).status, 404);
  }
  state.time += 7 * 24 * 3600 * 1000;
  assert.equal((await handle(new Request(path))).status, 404);
});

test("retries Stripe and email failures and recovers a failed database write without a second email", async () => {
  const { state, handle } = fixture();
  state.failStripe = true;
  assert.equal((await handle(webhook())).status, 503);
  state.failStripe = false;
  state.failEmailOnce = true;
  assert.equal((await handle(webhook())).status, 503);
  assert.equal(state.sent.size, 0);
  state.failPatch = true;
  assert.equal((await handle(webhook())).status, 503);
  state.failPatch = false;
  assert.equal((await handle(webhook())).status, 200);
  assert.equal(state.emailRequests, 3);
  assert.equal(state.sent.size, 1);
  assert.ok(state.order?.sent_at);
});

test("stops automatic resend outside the provider deduplication window", async () => {
  const { state, handle } = fixture();
  state.failPatch = true;
  assert.equal((await handle(webhook())).status, 503);
  state.time += 24 * 3600 * 1000;
  assert.equal((await handle(webhook(JSON.stringify(event), sign(JSON.stringify(event), state.time / 1000)))).status, 409);
  assert.equal(state.emailRequests, 1);
});

test("refuses to promise delivery when storage is public, the asset is absent or the redirect is unexpected", async () => {
  const { state, handle } = fixture();
  state.privateBucket = false;
  assert.equal((await handle(webhook())).status, 503);
  state.privateBucket = true;
  state.failStorage = true;
  assert.equal((await handle(webhook())).status, 503);
  state.failStorage = false;
  state.badStorageUrl = true;
  assert.equal((await handle(webhook())).status, 503);
  assert.equal(state.order, null);
  assert.equal(state.emailRequests, 0);
});
