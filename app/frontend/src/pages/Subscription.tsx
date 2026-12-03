import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTimeFormat } from '@/contexts/TimeFormatContext';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { supabase } from '@/lib/supabase';
import { getAnnualSavings, getSubscriptionPrice, SUBSCRIPTION_CHECKOUT_READY, checkoutUnavailableNotice } from '@/lib/subscriptionPricing';
import BottomNav from '@/components/BottomNav';
import PageHeader from '@/components/PageHeader';
import { LEMONSQUEEZY_CHECKOUT_ENDPOINT as CHECKOUT_ENDPOINT, buildCheckoutUrl } from '@/lib/lemonSqueezyCheckout';

const PLANS = [
  {
    id: 'free' as const,
    nameAr: 'مجاني',
    nameEn: 'Free',
    icon: '🌱',
    featuresAr: ['أوقات الصلاة', 'قارئ القرآن', 'عداد الأذكار', 'المخطط الأساسي'],
    featuresEn: ['Prayer Times', 'Quran Reader', 'Dhikr Counter', 'Basic Planner'],
  },
  {
    id: 'balanced' as const,
    nameAr: 'الحياة المتوازنة',
    nameEn: 'Balanced Life',
    icon: '⭐',
    featuresAr: ['تذكيرات متقدمة', 'تتبع نمط الحياة', 'رؤى الذكاء الاصطناعي', 'التخطيط الذكي', 'المراجعات اليومية'],
    featuresEn: ['Advanced Reminders', 'Lifestyle Tracking', 'AI Insights', 'Smart Planning', 'Daily Reviews'],
  },
  {
    id: 'family' as const,
    nameAr: 'أمانة العائلة',
    nameEn: 'Family Plan',
    icon: '👑',
    featuresAr: ['جميع مميزات الحياة المتوازنة', 'مشاركة العائلة', 'لوحة مشتركة', 'خزنة المستندات'],
    featuresEn: ['All Balanced features', 'Family Sharing', 'Shared Dashboard', 'Document Vault'],
  },
];

export default function Subscription() {
  const { language } = useLanguage();
  const { timeFormat } = useTimeFormat();
  const isAr = language === 'ar';
  const { tier: currentTier, status: currentStatus, billingCycle, currentPeriodEnd, loading: subLoading, isTrialActive, trialDaysRemaining, trialUsed, startTrial, refetch } = useSubscription();

  const requestedBilling = new URLSearchParams(window.location.search).get('billing');
  const selectedBilling = requestedBilling === 'yearly' || requestedBilling === 'monthly' ? requestedBilling : billingCycle;
  const [billing, setBilling] = useState<'monthly' | 'yearly'>(selectedBilling);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [trialLoading, setTrialLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'canceled'; text: string } | null>(null);
  // Handle URL params for success/canceled.
  //
  // KNOWN GAP since moving checkout initiation to Lemon Squeezy's hosted
  // buy-links: this only fires if the browser actually lands back on
  // /subscription?success=true, but static buy-links have no per-user
  // redirect_url query param - that's API-only (part of product_options on
  // the Create-a-Checkout endpoint), confirmed via Lemon Squeezy's own docs
  // and a 3-year-old open (unresolved) feature request asking for exactly
  // this on buy-links. Without a fixed confirmation-redirect URL configured
  // in each product's own Lemon Squeezy dashboard settings, a customer who
  // pays via one of these buy-links will see Lemon Squeezy's own receipt
  // page, not this banner, and has to navigate back to the app manually.
  // This does NOT affect whether they actually get access - the webhook
  // still grants it - only whether they see this specific on-page message.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('success') === 'true') {
      setMessage({
        type: 'success',
        text: isAr ? 'تم تفعيل اشتراكك بنجاح!' : 'Your subscription has been activated successfully!',
      });
      refetch();
      window.history.replaceState({}, '', window.location.pathname);
    } else if (params.get('canceled') === 'true') {
      setMessage({
        type: 'canceled',
        text: isAr ? 'تم إلغاء عملية الدفع' : 'Payment was canceled',
      });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [isAr, refetch]);

  // Update billing toggle when subscription data loads
  useEffect(() => {
    setBilling(selectedBilling);
  }, [selectedBilling]);

  const handleUpgrade = async (tier: 'balanced' | 'family') => {
    if (!SUBSCRIPTION_CHECKOUT_READY) return;
    setCheckoutLoading(tier);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setMessage({
          type: 'canceled',
          text: isAr ? 'يرجى تسجيل الدخول أولاً' : 'Please sign in first',
        });
        setCheckoutLoading(null);
        return;
      }

      // A trial-used account is routed through the API-based checkout
      // instead of the static buy-link, because only the API can set
      // checkout_options.skip_trial - genuinely suppressing Lemon Squeezy's
      // own native trial offer, rather than just disclosing it. Everyone
      // else goes straight to the buy-link, skipping the extra round trip
      // since skip_trial would be a no-op for a first-time user anyway.
      // (The Edge Function independently re-derives trial_used from the
      // database - this branch is purely an optimization, not the source of
      // enforcement.)
      if (trialUsed) {
        const response = await fetch(CHECKOUT_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            tier,
            billing,
            successUrl: `${window.location.origin}/subscription?success=true`,
          }),
        });
        const data = await response.json();
        if (data.url) {
          window.location.href = data.url;
        } else {
          setMessage({
            type: 'canceled',
            text: isAr ? 'حدث خطأ أثناء إنشاء جلسة الدفع' : 'Error creating checkout session',
          });
          setCheckoutLoading(null);
        }
        return;
      }

      // setCheckoutLoading is left set rather than cleared in a finally: the
      // page is navigating away, so there is nothing left here to reset it
      // for, and clearing it first would flash the button back to its
      // normal state for a frame before the browser actually leaves.
      const url = buildCheckoutUrl(tier, billing, { id: session.user.id, email: session.user.email });
      window.location.href = url;
    } catch {
      setMessage({
        type: 'canceled',
        text: isAr ? 'حدث خطأ أثناء إنشاء جلسة الدفع' : 'Error creating checkout session',
      });
      setCheckoutLoading(null);
    }
  };

  const handleManageSubscription = useCallback(async () => {
    setPortalLoading(true);
    try {
      // If user is on free tier, no subscription to manage
      if (currentTier === 'free') {
        setMessage({
          type: 'canceled',
          text: isAr
            ? 'ليس لديك اشتراك نشط حالياً. اختر خطة للاشتراك.'
            : 'You don\'t have an active subscription. Choose a plan to subscribe.',
        });
        setPortalLoading(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setMessage({
          type: 'canceled',
          text: isAr ? 'يرجى تسجيل الدخول أولاً' : 'Please sign in first',
        });
        setPortalLoading(false);
        return;
      }

      const response = await fetch(
        CHECKOUT_ENDPOINT,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            action: 'manage',
            returnUrl: window.location.href,
          }),
        }
      );

      const data = await response.json();
      if (data.url) {
        window.location.href = data.url;
      } else if (data.error === 'no_subscription' || data.error === 'Lemon Squeezy not configured') {
        setMessage({
          type: 'canceled',
          text: isAr
            ? 'إدارة الاشتراك غير متاحة حالياً. يرجى التواصل مع الدعم.'
            : 'Subscription management is not available yet. Please contact support.',
        });
      } else {
        setMessage({
          type: 'canceled',
          text: isAr
            ? 'إدارة الاشتراك غير متاحة حالياً. يرجى التواصل مع الدعم.'
            : 'Subscription management is not available yet. Please contact support.',
        });
      }
    } catch {
      setMessage({
        type: 'canceled',
        text: isAr
          ? 'إدارة الاشتراك غير متاحة حالياً. يرجى التواصل مع الدعم.'
          : 'Subscription management is not available yet. Please contact support.',
      });
    } finally {
      setPortalLoading(false);
    }
  }, [isAr, currentTier]);

  const handleStartTrial = async () => {
    setTrialLoading(true);
    try {
      const { error } = await startTrial();
      if (error === 'trial_already_used') {
        setMessage({
          type: 'canceled',
          text: isAr ? 'لقد استخدمت التجربة المجانية بالفعل لهذا الحساب.' : 'You already used your free trial on this account.',
        });
      } else if (error) {
        setMessage({
          type: 'canceled',
          text: isAr ? 'حدث خطأ ما. حاول مرة أخرى.' : 'Something went wrong. Please try again.',
        });
      }
    } finally {
      setTrialLoading(false);
    }
  };

  const currentPlanName = PLANS.find(p => p.id === currentTier);

  // Determine if user is on free tier (not trial, not paid)
  const isFreeTier = currentTier === 'free' && !isTrialActive;


  return (
    <div className="min-h-screen bg-background pb-20" dir={isAr ? 'rtl' : 'ltr'}>
      <PageHeader icon="💎" title={isAr ? 'إعدادات الاشتراك' : 'Subscription Settings'} />

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {/* Status Message */}
        {message && (
          <div
            className={`rounded-xl p-4 border ${
              message.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-red-500/10 border-red-500/30 text-red-400'
            }`}
          >
            <p className="text-sm font-medium">{message.text}</p>
          </div>
        )}

        {/* Social Proof Badge */}
        <div className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#c9a96e]/10 to-[#1a4a3a]/20 border border-[#c9a96e]/20">
          <span className="text-lg">🌍</span>
          <span className="text-sm font-semibold text-foreground">
            {isAr ? 'رفيقك الذكي لحياة أكثر تنظيمًا وتوازنًا' : 'Your smart companion for a more organized and balanced life'}
          </span>
          <span className="text-lg">✨</span>
        </div>

        {/* Trial Banner */}
        {isTrialActive && (
          <div className="rounded-2xl p-4 border border-[#c9a96e]/40 bg-[#c9a96e]/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#c9a96e]/20 flex items-center justify-center">
                <span className="text-xl">⏳</span>
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-foreground">
                  {isAr ? 'التجربة المجانية نشطة' : 'Free Trial Active'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isAr
                    ? `متبقي ${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'يوم' : 'أيام'}`
                    : `${trialDaysRemaining} ${trialDaysRemaining === 1 ? 'day' : 'days'} remaining`}
                </p>
              </div>
              <div className="text-2xl font-bold text-[#c9a96e]">{trialDaysRemaining}</div>
            </div>
          </div>
        )}

        {/* Start Free Trial CTA — hidden once the account has already used its trial */}
        {isFreeTier && !trialUsed && (
          <div className="rounded-2xl p-5 border-2 border-dashed border-[#c9a96e]/50 bg-gradient-to-br from-[#c9a96e]/5 to-transparent text-center">
            <span className="text-3xl mb-2 block">🎁</span>
            <h3 className="text-lg font-bold text-foreground mb-1">
              {isAr ? 'جرّب المميز مجاناً' : 'Try Premium Free'}
            </h3>
            <p className="text-sm text-muted-foreground mb-4">
              {isAr
                ? 'احصل على جميع المميزات لمدة 7 أيام بدون دفع'
                : 'Get all premium features for 7 days, no payment required'}
            </p>
            <button
              onClick={handleStartTrial}
              disabled={trialLoading}
              className="bg-gradient-to-r from-[#c9a96e] to-[#a67c3d] hover:from-[#b8944f] hover:to-[#956b2e] text-white font-semibold px-6 py-3 rounded-xl transition-all shadow-lg shadow-[#c9a96e]/20 disabled:opacity-50"
            >
              {isAr ? '🚀 ابدأ تجربة 7 أيام مجانية' : '🚀 Start 7-Day Free Trial'}
            </button>
          </div>
        )}

        {/* Current Plan */}
        <div className="bg-card rounded-2xl p-4 border border-border">
          <h3 className="text-sm text-muted-foreground mb-3">
            {isAr ? 'باقتك الحالية' : 'Current Plan'}
          </h3>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#c9a96e] to-[#a67c3d] flex items-center justify-center">
              <span className="text-xl">👑</span>
            </div>
            <div>
              <p className="text-foreground font-bold text-lg">
                {subLoading ? '...' : (isAr ? currentPlanName?.nameAr : currentPlanName?.nameEn)}
                {isTrialActive && (
                  <span className="text-xs ms-2 px-2 py-0.5 rounded-full bg-[#c9a96e]/20 text-[#c9a96e]">
                    {isAr ? 'تجربة' : 'Trial'}
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {billingCycle === 'yearly' ? (isAr ? 'اشتراك سنوي' : 'Yearly Plan') : (isAr ? 'اشتراك شهري' : 'Monthly Plan')}
              </p>
              {/* Renewal/expiry date. null for free/trial users and for any
                  provider whose webhook doesn't populate current_period_end
                  yet (currently Paddle) - shown only when we genuinely have
                  it, never a guessed date. */}
              {!isTrialActive && currentPeriodEnd && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {currentStatus === 'canceled'
                    ? (isAr ? 'ينتهي الوصول في ' : 'Access ends ')
                    : (isAr ? 'يتجدد في ' : 'Renews ')}
                  {new Date(currentPeriodEnd).toLocaleDateString(isAr ? 'ar' : 'en', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Manage Subscription */}
        {currentTier !== 'free' && !isTrialActive && (
          <div className="bg-card rounded-2xl p-4 border border-border">
            <h3 className="text-sm text-muted-foreground mb-2">
              {isAr ? 'إدارة الاشتراك' : 'Manage Subscription'}
            </h3>
            <p className="text-xs text-muted-foreground mb-4">
              {isAr
                ? 'إدارة طريقة الدفع، عرض الفواتير، أو إلغاء الاشتراك'
                : 'Manage payment method, view invoices, or cancel subscription'}
            </p>
            <button
              onClick={handleManageSubscription}
              disabled={portalLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-[#c9a96e] text-[#c9a96e] hover:bg-[#c9a96e]/10 font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
              <span>
                {portalLoading
                  ? (isAr ? 'جاري التحميل...' : 'Loading...')
                  : (isAr ? 'إدارة الاشتراك' : 'Manage Subscription')}
              </span>
            </button>
          </div>
        )}

        {/* Billing Toggle */}
        <div className="bg-card rounded-2xl p-4 border border-border">
          <h3 className="text-sm text-muted-foreground mb-3">
            {isAr ? 'الباقات المتاحة' : 'Available Plans'}
          </h3>
          <div className="flex items-center justify-center mb-4">
            <div className="bg-background rounded-full p-1 flex border border-border">
              <button
                onClick={() => setBilling('monthly')}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  billing === 'monthly' ? 'bg-primary text-white' : 'text-muted-foreground'
                }`}
              >
                {isAr ? 'شهري' : 'Monthly'}
              </button>
              <button
                onClick={() => setBilling('yearly')}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  billing === 'yearly' ? 'bg-primary text-white' : 'text-muted-foreground'
                }`}
              >
                {isAr ? 'سنوي' : 'Yearly'}
              </button>
            </div>
          </div>

          {!SUBSCRIPTION_CHECKOUT_READY && (
            <p className="mb-3 text-center text-sm text-muted-foreground">{checkoutUnavailableNotice(isAr)}</p>
          )}

          {/* Plan Cards */}
          <div className="space-y-3">
            {PLANS.map((plan) => {
              const isCurrent = currentTier === plan.id;
              const price = getSubscriptionPrice(plan.id, billing);
              const annualSavings = billing === 'yearly'
                ? getAnnualSavings(plan.id)
                : 0;
              const isLoading = checkoutLoading === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-4 border transition-all ${
                    isCurrent ? 'border-[#c9a96e] bg-[#c9a96e]/5' : 'border-[#1a4a3a]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xl">{plan.icon}</span>
                      <span className="text-foreground font-bold">
                        {isAr ? plan.nameAr : plan.nameEn}
                      </span>
                    </div>
                    <div className="text-end">
                      {price === 0 ? (
                        <span className="text-[#c9a96e] font-bold text-lg">
                          {isAr ? 'مجاني' : 'Free'}
                        </span>
                      ) : (
                        <div>
                          <span className="text-[#c9a96e] font-bold text-lg">{`$${price.toFixed(2)}`}</span>
                          <span className="text-muted-foreground text-xs">
                            {' '}{billing === 'yearly' ? (isAr ? '/سنة' : '/yr') : (isAr ? '/شهر' : '/mo')}
                          </span>
                          {annualSavings > 0 && (
                            <p className="text-xs text-muted-foreground">
                              {isAr ? `وفّر ${annualSavings}%` : `Save ${annualSavings}%`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <ul className="space-y-1.5 mb-3">
                    {(isAr ? plan.featuresAr : plan.featuresEn).map((feature, i) => (
                      <li key={i} className="flex items-center gap-2 text-sm text-muted-foreground">
                        <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {isCurrent ? (
                    <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#c9a96e]/10 border border-[#c9a96e]/30">
                      <svg className="w-4 h-4 text-[#c9a96e]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      <span className="text-[#c9a96e] text-sm font-medium">
                        {isAr ? 'باقتك الحالية' : 'Current Plan'}
                      </span>
                    </div>
                  ) : plan.id === 'free' ? (
                    <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-muted/30 border border-border">
                      <span className="text-muted-foreground text-sm font-medium">
                        {isAr ? 'الباقة الأساسية' : 'Basic Plan'}
                      </span>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleUpgrade(plan.id as 'balanced' | 'family')}
                      disabled={isLoading || !SUBSCRIPTION_CHECKOUT_READY}
                      className="w-full bg-[#c9a96e] hover:bg-[#b8944f] text-white font-semibold py-2.5 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading
                        ? (isAr ? 'جاري التحميل...' : 'Loading...')
                        : !SUBSCRIPTION_CHECKOUT_READY ? (isAr ? 'الشراء غير متاح' : 'Purchasing unavailable') : (isAr ? 'ترقية' : 'Upgrade')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>


        </div>

      </main>

      <BottomNav />
    </div>
  );
}