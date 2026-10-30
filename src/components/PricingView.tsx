import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  ShieldCheck,
} from 'lucide-react';
import {
  SubscriptionPlanInterval,
  openPaddlePlanCheckout,
  preloadPaddleCheckout,
} from '../lib/paddle';

interface PricingViewProps {
  userEmail?: string | null;
  userId?: string | null;
  isAuthenticated: boolean;
  onNavigateHome: () => void;
  onEnterDemoMode?: () => void;
}

const PLAN_FEATURES = [
  'Private Cloud Firestore lead and quote pipeline with multi-device sync',
  'Automated detection of 48-hour stalled quotes and unanswered inquiries',
  'Recurring customer service interval tracking and overdue repeat alerts',
  'AI Follow-Up Studio in 10 languages for WhatsApp, SMS, email, and calls',
  'Live AI Daily Business Briefings with concrete next-30-minute priorities',
  'AI Business Advisor conversion playbooks and one-click CSV lead export',
];

const CAPABILITY_BLOCKS = [
  {
    number: '01.',
    title: 'Automated Stalled Quote & Repeat Cycle Detection',
    description:
      'RevenuePilot AI monitors inquiry dates, quote ages, and completed job cycles automatically so undecided estimates and overdue repeat clients surface before revenue slips away.',
    metric: '48-hour stalled quote & repeat cycle alerts',
    spanClass: 'lg:col-span-7',
  },
  {
    number: '02.',
    title: '10-Language Customer Follow-Up Studio',
    description:
      'Generate natural customer replies in English, Spanish, French, German, Portuguese, Arabic, Hindi, Italian, Japanese, and Tagalog while preserving exact customer names and quoted prices.',
    metric: 'WhatsApp / SMS, Email & Call Scripts',
    spanClass: 'lg:col-span-5',
  },
  {
    number: '03.',
    title: 'Daily Executive Briefings & Business Advisor',
    description:
      'Start the morning with a live summary of open recoverable value, highest-priority customer check-ins, and tailored operational recommendations grounded in your real pipeline.',
    metric: 'Live Gemini analysis with server-side auth',
    spanClass: 'lg:col-span-5',
  },
  {
    number: '04.',
    title: 'Strict Tenant Isolation Across Every Device',
    description:
      'Every workspace is scoped to your verified account in Cloud Firestore. Review leads from the office desktop or mobile phone between appointments with instant synchronization.',
    metric: 'Per-account Firestore security rules + CSV export',
    spanClass: 'lg:col-span-7',
  },
];

const FAQ_ITEMS = [
  {
    question:
      'What is the difference between the $19 Monthly and $190 Annual plans?',
    answer:
      'Both plans include complete, unrestricted access to every RevenuePilot AI feature, including unlimited customer lead tracking, live AI briefings, 10-language follow-up generation, and multi-device Cloud Firestore sync. Choosing Annual ($190/year) saves $38 per year—equivalent to 2 months free compared to monthly billing.',
  },
  {
    question: 'Do I need to sign in before viewing plans or starting checkout?',
    answer:
      'No. This pricing page at /pricing is publicly accessible directly by URL without signing in, and you can launch secure Paddle checkout directly from either plan.',
  },
  {
    question: 'How are billing, taxes, and invoices handled?',
    answer:
      'All subscriptions are processed securely through Paddle as our Merchant of Record. Applicable local sales tax or VAT is calculated transparently during checkout, and itemized tax-compliant receipts are delivered automatically by email.',
  },
  {
    question: 'Can I cancel my subscription at any time?',
    answer:
      'Yes. Both Monthly and Annual subscriptions can be cancelled at any time with no cancellation fee. Your workspace remains active through the end of your current paid billing period and will not renew afterward.',
  },
];

export const PricingView: React.FC<PricingViewProps> = ({
  userEmail,
  userId,
  isAuthenticated,
  onNavigateHome,
  onEnterDemoMode,
}) => {
  const [loadingPlan, setLoadingPlan] =
    useState<SubscriptionPlanInterval | null>(null);
  const [checkoutNotice, setCheckoutNotice] = useState<{
    plan: SubscriptionPlanInterval;
    message?: string;
  } | null>(null);

  // Preload Paddle Live SDK and price IDs on mount so checkout opens immediately on click
  useEffect(() => {
    void preloadPaddleCheckout();
  }, []);

  const handleHomeLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onNavigateHome();
    }
  };

  const handleSelectPlan = async (plan: SubscriptionPlanInterval) => {
    setLoadingPlan(plan);
    setCheckoutNotice(null);
    try {
      const result = await openPaddlePlanCheckout({
        plan,
        customerEmail: userEmail,
        userId,
      });
      if (!result.opened) {
        setCheckoutNotice({
          plan,
          message: result.error,
        });
      }
    } finally {
      setLoadingPlan(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Single Row, 3 Distinct Zones Separated by gap-8 */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={handleHomeLinkClick}
            className="font-display text-lg font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md"
          >
            RevenuePilot AI
          </a>

          {/* Zone 2: 4 Concise Single-Line Navigation Links */}
          <nav
            aria-label="Pricing Page Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#plans"
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Plans
            </a>
            <a
              href="#capabilities"
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#faq"
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Billing FAQ
            </a>
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workspace
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className="min-h-[40px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              {isAuthenticated ? (
                <>
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>Back to Workspace</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero & Subscription Plans Section */}
        <section
          id="plans"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 pb-14"
        >
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-emerald-700">
              RevenuePilot AI Subscriptions
            </p>
            <h1 className="mt-2 font-display text-[clamp(2.25rem,4vw,3.25rem)] font-bold tracking-tight text-[#0B192C] leading-[1.12] text-balance">
              Simple, transparent pricing for small service businesses.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Recover undecided customer quotes, catch overdue repeat bookings,
              and draft personalized follow-ups in 10 languages inside one
              private Cloud Firestore workspace.
            </p>
          </div>

          {checkoutNotice && (
            <div
              role="status"
              className="mt-8 p-4 sm:p-5 rounded-xl bg-white border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0B192C]">
                  {checkoutNotice.plan === 'annual'
                    ? 'Annual Plan ($190/year) selected'
                    : 'Monthly Plan ($19/month) selected'}
                </p>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {checkoutNotice.message ||
                    (isAuthenticated
                      ? `Signed in as ${userEmail || 'your verified account'}. Click Retry Checkout or return to your workspace.`
                      : 'Sign in or create your RevenuePilot AI workspace to link your business account and complete subscription setup.')}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => handleSelectPlan(checkoutNotice.plan)}
                  className="min-h-[40px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Retry Checkout
                </button>
                <a
                  href="/"
                  onClick={handleHomeLinkClick}
                  className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>
                    {isAuthenticated
                      ? 'Return to Workspace'
                      : 'Continue to Account'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </div>
          )}

          {/* Side-by-Side Monthly $19 & Annual $190 Plan Cards */}
          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
            {/* Plan 1: Monthly $19 */}
            <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0B192C]">
                      Monthly Plan
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-500">
                      Flexible month-to-month access for active service teams
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                    Billed monthly
                  </span>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-tight text-[#0B192C]">
                    $19
                  </span>
                  <span className="text-sm font-medium text-slate-500">
                    USD / month
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
                  Renews monthly at $19 · Cancel renewal anytime
                </p>

                <ul className="mt-7 space-y-3.5 text-sm text-slate-700">
                  {PLAN_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => handleSelectPlan('monthly')}
                  className="w-full min-h-[46px] px-5 py-2.5 bg-[#0B192C] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B192C] focus-visible:ring-offset-2"
                >
                  <span>
                    {loadingPlan === 'monthly'
                      ? 'Opening Checkout...'
                      : 'Subscribe Monthly — $19/mo'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </article>

            {/* Plan 2: Annual $190 */}
            <article className="bg-[#0B192C] text-white border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-white/12">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white tracking-wide">
                      Annual Plan
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-300">
                      Year-round pipeline tracking with 2 months free
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                    Save $38/yr
                  </span>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-tight text-white">
                    $190
                  </span>
                  <span className="text-sm font-medium text-slate-300">
                    USD / year
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-300 font-mono tabular-nums">
                  Equivalent to $15.83/mo · Billed $190 annually · Cancel anytime
                </p>

                <ul className="mt-7 space-y-3.5 text-sm text-slate-200">
                  {PLAN_FEATURES.map((feature) => (
                    <li key={feature} className="flex items-start gap-3">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-white/12">
                <button
                  type="button"
                  disabled={loadingPlan !== null}
                  onClick={() => handleSelectPlan('annual')}
                  className="w-full min-h-[46px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B192C]"
                >
                  <span>
                    {loadingPlan === 'annual'
                      ? 'Opening Checkout...'
                      : 'Subscribe Annually — $190/yr'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </article>
          </div>

          {/* Transparent Merchant-of-Record Checkout Notice */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 px-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Secure live subscription checkout and tax invoicing powered by
                Paddle. Prices listed in USD before applicable local tax.
              </span>
            </div>
            {onEnterDemoMode && (
              <button
                type="button"
                onClick={onEnterDemoMode}
                className="font-medium text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                Explore Interactive Demo Mode
              </button>
            )}
          </div>
        </section>

        {/* Core Capabilities Bento Grid */}
        <section
          id="capabilities"
          className="border-t border-slate-200 bg-white py-14 sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                Built for local service operations
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600">
                Every subscription includes the full RevenuePilot AI toolkit for
                cleaning companies, home maintenance teams, salons, repair
                shops, and appointment practices.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {CAPABILITY_BLOCKS.map((block) => (
                <div
                  key={block.number}
                  className={`${block.spanClass} bg-slate-50/70 border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4`}
                >
                  <div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                      {block.number}
                    </span>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#0B192C]">
                      {block.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {block.description}
                    </p>
                  </div>
                  <p className="pt-3 border-t border-slate-200/80 font-mono text-xs text-slate-500">
                    {block.metric}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Billing & Subscription FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200 bg-slate-50 py-14 sm:py-16"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
              Billing &amp; Subscription Questions
            </h2>
            <div className="mt-6 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {FAQ_ITEMS.map((item) => (
                <div key={item.question} className="p-5 sm:p-6">
                  <h3 className="font-display text-base font-semibold text-[#0B192C]">
                    {item.question}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-md bg-emerald-600 text-white inline-flex items-center justify-center shrink-0">
              <Briefcase className="w-3.5 h-3.5" />
            </span>
            <span className="font-display text-sm font-bold text-[#0B192C]">
              RevenuePilot AI
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Monthly $19 USD · Annual $190 USD
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/pricing"
              className="text-slate-700 font-medium whitespace-nowrap"
            >
              Pricing
            </a>
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className="hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Workspace' : 'Workspace Sign In'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
