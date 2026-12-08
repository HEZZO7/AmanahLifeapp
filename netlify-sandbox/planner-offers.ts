import { LIVE_PRICE_ID, LIVE_PRODUCT_ID, PRICE_ID, PRODUCT_ID } from "../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";

export const planners = [
  { slug: "desert-gold", name: "Desert Gold", amount: 999,
    live: [LIVE_PRODUCT_ID, LIVE_PRICE_ID],
    sandbox: ["ls-1150053-3e30c2a8-b467-4da2-8c03-f9a72839e940", "price_1UiXK8PUjypCRR07EufCYRFU"] },
  { slug: "royal-green", name: "Royal Green", amount: 999,
    live: ["prod_VjBMJdVypGYz7a", "price_1UhizPJXZRnsRgvRCS9p5SfO"],
    sandbox: ["ls-1149890-27596a0d-0780-4660-afd6-a23fb7573e2f", "price_1UiXJzPUjypCRR07E0Z8NrfF"] },
  { slug: "royal-navy", name: "Royal Navy", amount: 999,
    live: ["prod_VjBQCJGXBMzW65", "price_1Uhj3sJXZRnsRgvRIYlzrK9F"],
    sandbox: ["ls-1150017-a7917bd1-bb40-4328-bdc6-79346a737050", "price_1UiXJvPUjypCRR07d9YSyTeq"] },
  { slug: "clean-white", name: "Clean White", amount: 999,
    live: ["prod_VjBLlBjqt62Nmf", "price_1UhiyzJXZRnsRgvRcdzlPz1k"],
    sandbox: ["ls-1150076-bf8324da-7c0a-448d-9a1d-fa69a4214985", "price_1UiXJxPUjypCRR07QSYfaGVf"] },
  { slug: "complete-collection", name: "Complete Collection", amount: 1999,
    live: ["prod_VjBK8N9iulHXuI", "price_1UhixkJXZRnsRgvR1JAAfmy3"],
    sandbox: ["ls-1150124-502790d6-056d-428d-bee2-dba50de4d0af", "price_1UiXK2PUjypCRR07Gkeo6C4p"] },
] as const;

export function plannerOffers(livemode: boolean, env: NodeJS.ProcessEnv) {
  const migrationSandbox = !livemode && env.STRIPE_SANDBOX_CATALOG === "migration";
  // The existing Sandbox deployment retains its original Gold-only catalog.
  const catalog = livemode || migrationSandbox ? planners : planners.slice(0, 1);
  return catalog.flatMap(({ slug, name, amount, live, sandbox }) => {
    const [productId, priceId] = livemode ? live : migrationSandbox ? sandbox : [PRODUCT_ID, PRICE_ID];
    const suffix = slug.toUpperCase().replaceAll("-", "_");
    const key = `STRIPE_${livemode ? "LIVE" : "SANDBOX"}_${suffix}_PAYMENT_LINK_ID`;
    const paymentLink = env[key] ?? "";
    if ((livemode || migrationSandbox) && !/^plink_[a-z0-9]+$/i.test(paymentLink)) return [];
    return [{ slug, name, amount, productId, priceId, paymentLink }];
  });
}

export function selectPlannerOffer(offers: ReturnType<typeof plannerOffers>, priceId: string, paymentLink: string | null) {
  const matches = paymentLink ? offers.filter((offer) => offer.paymentLink === paymentLink) : [];
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return undefined;
  return offers.find((offer) => !offer.paymentLink && offer.priceId === priceId);
}
