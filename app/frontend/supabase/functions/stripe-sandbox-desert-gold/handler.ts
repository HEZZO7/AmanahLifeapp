export const FUNCTION_NAME = "stripe-sandbox-desert-gold";
export const PRODUCT_ID = "amanahlife_rc074_gold";
export const PRICE_ID = "price_1Ud7rTJXZRnsRgvRaFfiSoBC";
const FILE_BUCKET = "stripe-sandbox-fulfillment";
export const FILE_NAME = "AmanahLife-Desert-Gold.zip";
const ORDER_TABLE = "stripe_sandbox_desert_gold_orders";
const DOWNLOAD_LIFETIME = 7 * 24 * 60 * 60 * 1000;
const SEND_RETRY_WINDOW = 23 * 60 * 60 * 1000;
const SIGNATURE_TOLERANCE_SECONDS = 300;
const MAX_BODY_BYTES = 128 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

export interface Config {
  origin: string;
  serviceKey: string;
  stripeKey: string;
  webhookSecret: string;
  resendKey: string;
  sender: string;
  recipient: string;
}

interface CheckoutEvent {
  livemode?: boolean;
  type?: string;
  data?: { object?: { id?: string; object?: string } };
}

interface CheckoutSession {
  id: string;
  livemode: boolean;
  mode: string;
  status: string;
  payment_status: string;
  payment_intent: string | null;
  payment_link?: string | null;
  customer_details?: { email?: string };
  total_details?: { amount_discount: number };
  line_items?: {
    has_more: boolean;
    data: Array<{
      quantity: number;
      price?: { id: string; product: string; type: string; currency: string; unit_amount: number };
    }>;
  };
}

export interface Order {
  product_slug?: string;
  checkout_session_id: string;
  payment_intent_id: string;
  token: string;
  created_at: string;
  email_payload: { from: string; to: string[]; subject: string; text: string };
  sent_at: string | null;
}

function result(status: number, body = "") {
  return new Response(body || null, { status, headers: HEADERS });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const buffer = new Uint8Array(MAX_BODY_BYTES);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, size);
      if (size + value.length > buffer.length) {
        await reader.cancel();
        return null;
      }
      buffer.set(value, size);
      size += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

async function hasValidSignature(body: Uint8Array, header: string, secret: string, now: number) {
  const parts = header.split(",").map((part) => part.trim());
  const timestamps = parts.filter((part) => part.startsWith("t="));
  if (timestamps.length !== 1 || !/^t=\d{1,12}$/.test(timestamps[0])) return false;
  const timestamp = timestamps[0].slice(2);
  if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) {
    return false;
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
  );
  const prefix = encoder.encode(`${timestamp}.`);
  const message = new Uint8Array(prefix.length + body.length);
  message.set(prefix);
  message.set(body, prefix.length);
  for (const signature of parts.filter((part) => /^v1=[0-9a-f]{64}$/i.test(part))) {
    const bytes = Uint8Array.from(signature.slice(3).match(/../g)!, (byte) => parseInt(byte, 16));
    if (await crypto.subtle.verify("HMAC", key, bytes, message)) return true;
  }
  return false;
}

export function readConfig(env: (name: string) => string | undefined): Config | null {
  const config = {
    origin: env("STRIPE_SANDBOX_SUPABASE_ORIGIN") ?? "",
    serviceKey: env("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    stripeKey: env("STRIPE_SANDBOX_API_KEY") ?? "",
    webhookSecret: env("STRIPE_SANDBOX_WEBHOOK_SECRET") ?? "",
    resendKey: env("STRIPE_SANDBOX_RESEND_API_KEY") ?? "",
    sender: env("STRIPE_SANDBOX_FROM_EMAIL") ?? "",
    recipient: env("STRIPE_SANDBOX_RECIPIENT")?.trim().toLowerCase() ?? "",
  };
  const runtimeUrl = env("SUPABASE_URL")?.replace(/\/$/, "");
  if (env("STRIPE_SANDBOX_FULFILLMENT_ENABLED") !== "true" ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(config.origin) ||
    config.origin !== runtimeUrl ||
    config.origin === "https://nyhsnvjdgifphwkqzwel.supabase.co" ||
    !/^(sk|rk)_test_\w+$/.test(config.stripeKey) || !/^whsec_\w+$/.test(config.webhookSecret) ||
    !/^re_\w+$/.test(config.resendKey) || !config.serviceKey || !config.sender ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.recipient)) return null;
  return config;
}

export function createHandler(configuration: Config | null, requestApi = fetch, now = Date.now) {
  if (!configuration) return () => result(503, "Sandbox fulfillment unavailable");
  const config = configuration;
  const { origin } = config;
  const json = createJsonClient(requestApi);
  const serviceHeaders = { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` };
  const orderUrl = `${origin}/rest/v1/${ORDER_TABLE}`;
  const assetPath = `${FILE_BUCKET}/${FILE_NAME}`;

  async function signedDownload() {
    const storage = `${origin}/storage/v1`;
    const bucket = await json<{ public: boolean }>(`${storage}/bucket/${FILE_BUCKET}`, {
      headers: serviceHeaders,
    });
    if (bucket.public !== false) throw new Error("Storage bucket must be private");
    const { signedURL } = await json<{ signedURL: string }>(`${storage}/object/sign/${assetPath}`, {
      method: "POST",
      headers: { ...serviceHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 60 }),
    });
    const prefix = `/object/sign/${assetPath}?token=`;
    if (!signedURL.startsWith(prefix)) throw new Error("Unexpected download path");
    const url = new URL(`${storage}${signedURL}`);
    if (url.pathname !== `/storage/v1/object/sign/${assetPath}` ||
      !url.searchParams.get("token") || url.hash) throw new Error("Unexpected download URL");
    url.searchParams.set("download", FILE_NAME);
    return url.href;
  }

  async function findOrder(sessionId: string) {
    const [order] = await json<Order[]>(orderQuery(sessionId), { headers: serviceHeaders });
    return order;
  }

  const orderQuery = (sessionId: string) => `${orderUrl}?checkout_session_id=eq.${sessionId}`;
  return createSandboxHandler(config, {
    pathPrefix: "/functions/v1",
    signedDownload,
    findOrder,
    async reserveOrder({ created_at: _createdAt, sent_at: _sentAt, ...order }) {
      const [inserted] = await json<Order[]>(`${orderUrl}?on_conflict=checkout_session_id`, {
        method: "POST",
        headers: {
          ...serviceHeaders,
          "Content-Type": "application/json",
          Prefer: "resolution=ignore-duplicates,return=representation",
        },
        body: JSON.stringify(order),
      });
      return inserted ?? await findOrder(order.checkout_session_id);
    },
    async findDownload(token) {
      const [order] = await json<Array<Pick<Order, "created_at">>>(
        `${orderUrl}?token=eq.${token}&select=created_at`, { headers: serviceHeaders },
      );
      return order;
    },
    async markSent(order, timestamp) {
      await json<Order[]>(`${orderQuery(order.checkout_session_id)}&sent_at=is.null`, {
        method: "PATCH",
        headers: { ...serviceHeaders, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ sent_at: timestamp }),
      });
    },
  }, requestApi, now);
}

type PaymentConfig = Omit<Config, "serviceKey">;

export interface Delivery {
  pathPrefix: string;
  signedDownload(token?: string, productSlug?: string): Promise<string>;
  findOrder(sessionId: string, paymentIntentId: string): Promise<Order | null | undefined>;
  reserveOrder(order: Order): Promise<Order | null | undefined>;
  findDownload(token: string): Promise<Pick<Order, "created_at" | "product_slug"> | null | undefined>;
  markSent(order: Order, timestamp: string): Promise<void>;
}

function createJsonClient(requestApi: typeof fetch) {
  return async function json<T>(url: string, options: RequestInit): Promise<T> {
    const response = await requestApi(url, {
      ...options, redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Upstream request failed");
    return await response.json() as T;
  };
}

export function createSandboxHandler(config: PaymentConfig, delivery: Delivery, requestApi = fetch, now = Date.now) {
  return createDesertGoldHandler(config, delivery, { livemode: false, recipient: config.recipient }, requestApi, now);
}

export const LIVE_FUNCTION_NAME = "stripe-live-desert-gold";
export const LIVE_PRODUCT_ID = "prod_VjBLSnVwzcMOqT";
export const LIVE_PRICE_ID = "price_1UhizBJXZRnsRgvRrhrDU7xG";

export interface PlannerOffer {
  slug: string;
  name: string;
  productId: string;
  priceId: string;
  amount: number;
}

type Channel = ({ livemode: false; recipient: string } | { livemode: true; paymentLink: string }) & {
  selectOffer?: (priceId: string, paymentLink: string | null) => PlannerOffer | undefined;
};

export function createDesertGoldHandler(
  config: Omit<PaymentConfig, "recipient">, delivery: Delivery, channel: Channel, requestApi = fetch, now = Date.now,
) {
  const base = `/${channel.livemode ? LIVE_FUNCTION_NAME : FUNCTION_NAME}`;
  const productId = channel.livemode ? LIVE_PRODUCT_ID : PRODUCT_ID;
  const priceId = channel.livemode ? LIVE_PRICE_ID : PRICE_ID;
  const desertGold = { slug: "desert-gold", name: "Desert Gold", productId, priceId, amount: 999 };
  const sessionPattern = channel.livemode ? /^cs_live_[a-z0-9_]+$/i : /^cs_test_[a-z0-9_]+$/i;
  const endpoint = `${config.origin}${delivery.pathPrefix}${base}`;
  const json = createJsonClient(requestApi);

  async function fulfill(sessionId: string) {
    const session = await json<CheckoutSession>(
      `https://api.stripe.com/v1/checkout/sessions/${sessionId}?expand%5B%5D=line_items`,
      {
        headers: { Authorization: `Bearer ${config.stripeKey}`, "Stripe-Version": "2025-09-30.clover" },
      },
    );
    const payment = session.payment_intent;
    const email = session.customer_details?.email?.trim().toLowerCase();
    const items = session.line_items;
    const item = items?.data[0];
    const price = item?.price;
    const paymentLink = session.payment_link ?? null;
    const offer = channel.selectOffer
      ? channel.selectOffer(price?.id ?? "", paymentLink)
      : (!channel.livemode || paymentLink === channel.paymentLink) ? desertGold : undefined;
    if (session.id !== sessionId || session.livemode !== channel.livemode || session.mode !== "payment" ||
      session.status !== "complete" || session.payment_status !== "paid" ||
      !payment || !/^pi_[a-z0-9_]+$/i.test(payment) || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (!channel.livemode && email !== channel.recipient) ||
      items?.has_more !== false || items.data.length !== 1 || item?.quantity !== 1 ||
      !offer || !price || price.id !== offer.priceId || price.product !== offer.productId ||
      price.type !== "one_time" || price.currency !== "usd" || price.unit_amount !== offer.amount ||
      session.total_details?.amount_discount !== 0) return result(200, "Ignored");

    let order = await delivery.findOrder(sessionId, payment);
    if (!order) {
      await delivery.signedDownload(undefined, offer.slug);
      const token = crypto.randomUUID();
      order = await delivery.reserveOrder({
        ...(offer.slug === desertGold.slug ? {} : { product_slug: offer.slug }),
        checkout_session_id: sessionId,
        payment_intent_id: payment,
        token,
        created_at: new Date(now()).toISOString(),
        sent_at: null,
        email_payload: {
          from: config.sender,
          to: [email],
          subject: `${channel.livemode ? "" : "[Sandbox] "}AmanahLife ${offer.name} download`,
          text: `Download your ${offer.name} planner within 7 days.\n` +
            `حمّل مخطط ${offer.name} الخاص بك خلال 7 أيام.\n\n${endpoint}/download/${token}`,
        },
      });
    }
    if (!order || order.checkout_session_id !== sessionId || order.payment_intent_id !== payment ||
      (order.product_slug ?? desertGold.slug) !== offer.slug ||
      order.email_payload.to[0] !== email) {
      throw new Error("Order identity unavailable");
    }
    if (order.sent_at) return result(200, "Already delivered");
    if (now() - Date.parse(order.created_at) >= SEND_RETRY_WINDOW) {
      console.error("Stripe planner delivery requires reconciliation");
      return result(409, "Delivery requires reconciliation");
    }
    const sent = await json<{ id?: string }>("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.resendKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `amanahlife/${offer.slug}/${sessionId}`,
      },
      body: JSON.stringify(order.email_payload),
    });
    if (!sent.id) throw new Error("Email acceptance not confirmed");
    await delivery.markSent(order, new Date(now()).toISOString());
    return result(200, "Delivered");
  }

  return async (request: Request) => {
    const pathname = new URL(request.url).pathname;
    const prefix = delivery.pathPrefix;
    // Some gateways strip the public function prefix before invoking the handler.
    const path = prefix && pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname;
    try {
      if (path === `${base}/healthz` && request.method === "GET") {
        return result(200, "Fulfillment endpoint reachable");
      }
      if (path.startsWith(`${base}/download/`) && request.method === "GET") {
        const token = path.slice(`${base}/download/`.length);
        if (!UUID.test(token)) return result(404);
        const order = await delivery.findDownload(token);
        if (!order || now() - Date.parse(order.created_at) >= DOWNLOAD_LIFETIME) return result(404);
        return new Response(null, { status: 302, headers: { ...HEADERS, Location: await delivery.signedDownload(token, order.product_slug) } });
      }
      if (path !== base) return result(404);
      if (request.method !== "POST") return result(405);
      const header = request.headers.get("stripe-signature");
      if (!header || header.length > 4096) return result(400, "Invalid signature");
      const body = await readBody(request);
      if (!body) return result(413);
      if (!await hasValidSignature(body, header, config.webhookSecret, now())) {
        return result(400, "Invalid signature");
      }
      let event: CheckoutEvent;
      try {
        event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body));
      } catch {
        return result(400, "Invalid event");
      }
      const session = event?.data?.object;
      if (event?.livemode !== channel.livemode ||
        (event.type !== "checkout.session.completed" &&
          event.type !== "checkout.session.async_payment_succeeded") ||
        session?.object !== "checkout.session" || typeof session.id !== "string" ||
        !sessionPattern.test(session.id)) return result(200, "Ignored");
      return await fulfill(session.id);
    } catch {
      console.error("Stripe planner fulfillment upstream failure");
      return result(503, "Fulfillment temporarily unavailable");
    }
  };
}
