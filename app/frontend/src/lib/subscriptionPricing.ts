// Enable checkout only after the provider catalog is reconciled for this channel.
export const SUBSCRIPTION_CHECKOUT_READY = import.meta.env.VITE_SUBSCRIPTION_CHECKOUT_READY === 'true';

export const SUBSCRIPTION_PRICES = {
  free: { monthly: 0, yearly: 0 },
  balanced: { monthly: 499, yearly: 3999 },
  family: { monthly: 899, yearly: 6999 },
} as const;

type Plan = keyof typeof SUBSCRIPTION_PRICES;

export function getSubscriptionPrice(plan: Plan, billing: 'monthly' | 'yearly') {
  return SUBSCRIPTION_PRICES[plan][billing] / 100;
}

export function getAnnualSavings(plan: Plan) {
  const { monthly, yearly } = SUBSCRIPTION_PRICES[plan];
  return monthly === 0 ? 0 : Math.round(100 * (1 - yearly / (12 * monthly)));
}

export function checkoutUnavailableNotice(isArabic: boolean) {
  return isArabic
    ? 'الاشتراكات الجديدة غير متاحة مؤقتًا.'
    : 'New subscriptions are temporarily unavailable.';
}
