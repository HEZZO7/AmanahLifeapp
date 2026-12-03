// The proposed catalog is only shown in isolated builds until checkout is reconciled.
export const REVIEW_PRICING_ENABLED = import.meta.env.VITE_REVIEW_SUBSCRIPTION_PRICING === 'true';

export const REVIEW_SUBSCRIPTION_PRICES = {
  free: { monthly: 0, yearly: 0 },
  balanced: { monthly: 499, yearly: 3999 },
  family: { monthly: 899, yearly: 6999 },
} as const;

type Plan = keyof typeof REVIEW_SUBSCRIPTION_PRICES;

export function getReviewSubscriptionPrice(plan: Plan, billing: 'monthly' | 'yearly') {
  return REVIEW_SUBSCRIPTION_PRICES[plan][billing] / 100;
}

export function getReviewAnnualSavings(plan: Plan) {
  const { monthly, yearly } = REVIEW_SUBSCRIPTION_PRICES[plan];
  return monthly === 0 ? 0 : Math.round(100 * (1 - yearly / (12 * monthly)));
}

export function reviewPricingNotice(isArabic: boolean) {
  return isArabic
    ? 'أسعار للمراجعة بالدولار الأمريكي. الشراء غير متاح في هذه النسخة.'
    : 'Preview prices in USD. Purchasing is unavailable in this build.';
}
