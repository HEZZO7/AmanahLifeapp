import type { Delivery, Order } from "../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";

export interface OrderStore {
  read(key: string): Promise<{ data: unknown; etag: string } | null>;
  write(key: string, data: unknown, condition: { onlyIfNew: true } | { onlyIfMatch: string }): Promise<boolean>;
}

export function netlifyDelivery(store: OrderStore, signedDownload: Delivery["signedDownload"]): Delivery {
  const paymentKey = (id: string) => `payments/${id}`;
  const tokenKey = (id: string) => `downloads/${id}`;
  const getOrder = async (id: string) => (await store.read(paymentKey(id)))?.data as Order | undefined;

  return {
    pathPrefix: "",
    signedDownload,
    findOrder(_sessionId, paymentId) {
      return getOrder(paymentId);
    },
    async reserveOrder(candidate) {
      const key = paymentKey(candidate.payment_intent_id);
      await store.write(key, candidate, { onlyIfNew: true });
      return getOrder(candidate.payment_intent_id);
    },
    async findDownload(token) {
      const payment = (await store.read(tokenKey(token)))?.data;
      if (typeof payment !== "string" || !/^pi_[a-z0-9_]+$/i.test(payment)) return null;
      const order = await getOrder(payment);
      return order?.token === token && order.sent_at ? order : null;
    },
    async markSent(order, timestamp) {
      const key = paymentKey(order.payment_intent_id);
      const token = tokenKey(order.token);
      await store.write(token, order.payment_intent_id, { onlyIfNew: true });
      if ((await store.read(token))?.data !== order.payment_intent_id) {
        throw new Error("Download token record conflict");
      }
      const entry = await store.read(key);
      const previous = entry?.data as Order | undefined;
      if (!entry || previous?.token !== order.token) throw new Error("Order record unavailable");
      if (previous.sent_at) return;
      const marked = await store.write(key, { ...previous, sent_at: timestamp }, { onlyIfMatch: entry.etag });
      if (!marked && !(await getOrder(order.payment_intent_id))?.sent_at) {
        throw new Error("Order confirmation could not be stored");
      }
    },
  };
}

export function netlifySandboxConfig(env: NodeJS.ProcessEnv, origin: string, siteName: string, published: boolean) {
  const config = {
    origin,
    stripeKey: env.STRIPE_SANDBOX_API_KEY ?? "",
    webhookSecret: env.STRIPE_SANDBOX_WEBHOOK_SECRET ?? "",
    resendKey: env.STRIPE_SANDBOX_RESEND_API_KEY ?? "",
    sender: env.STRIPE_SANDBOX_FROM_EMAIL ?? "",
    recipient: env.STRIPE_SANDBOX_RECIPIENT?.trim().toLowerCase() ?? "",
  };
  if (siteName !== "tiny-pothos-02385e" || published ||
    env.STRIPE_SANDBOX_FULFILLMENT_ENABLED !== "true" ||
    env.STRIPE_SANDBOX_NETLIFY_ORIGIN !== origin ||
    !/^https:\/\/[a-z0-9-]+--tiny-pothos-02385e\.netlify\.app$/.test(origin) ||
    !/^(sk|rk)_test_\w+$/.test(config.stripeKey) || !/^whsec_\w+$/.test(config.webhookSecret) ||
    !/^re_\w+$/.test(config.resendKey) || !config.sender ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.recipient)) return null;
  return config;
}

export function netlifyLiveConfig(env: NodeJS.ProcessEnv, origin: string, siteId: string, published: boolean) {
  const config = {
    origin,
    stripeKey: env.STRIPE_LIVE_API_KEY ?? "",
    webhookSecret: env.STRIPE_LIVE_WEBHOOK_SECRET ?? "",
    resendKey: env.STRIPE_LIVE_RESEND_API_KEY ?? "",
    sender: env.STRIPE_LIVE_FROM_EMAIL ?? "",
    paymentLink: env.STRIPE_LIVE_DESERT_GOLD_PAYMENT_LINK_ID ?? "",
  };
  if (!published || env.STRIPE_LIVE_FULFILLMENT_ENABLED !== "true" ||
    !/^[a-f0-9-]{36}$/i.test(siteId) || siteId !== env.STRIPE_LIVE_NETLIFY_SITE_ID ||
    env.STRIPE_LIVE_NETLIFY_ORIGIN !== origin || !/^https:\/\/[a-z0-9.-]+$/.test(origin) || origin.includes("--") ||
    !/^rk_live_\w+$/.test(config.stripeKey) || !/^whsec_\w+$/.test(config.webhookSecret) ||
    !/^re_\w+$/.test(config.resendKey) || config.sender !== "downloads@delivery.amanahlife.com" ||
    !/^plink_[a-z0-9]+$/i.test(config.paymentLink)) return null;
  return config;
}
