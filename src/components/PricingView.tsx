import React, { useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  ShieldCheck,
} from 'lucide-react';

type SubscriptionPlanInterval = 'monthly' | 'annual';

interface PricingViewProps {
  userEmail?: string | null;
  userId?: string | null;
  isAuthenticated: boolean;
  onNavigateHome: () => void;
  onEnterDemoMode?: () => void;
}

const PLAN_FEATURES = [
  'Private Cloud Firestore lead and quote pipeline with multi-device sync',
  'Automatic in-app detection of 48-hour stalled quotes and unanswered inquiries',
  'Recurring customer service interval tracking with in-app overdue signals',
  '10-language AI follow-up drafts; optional scheduled email is available only after provider setup, sender verification, and customer opt-in',
  'On-demand AI Daily Business Briefings with concrete next-30-minute priorities',
  'AI Business Advisor conversion playbooks and one-click CSV lead export',
];

const CAPABILITY_BLOCKS = [
  {
    number: '01.',
    title: 'Automated Stalled Quote & Repeat Cycle Detection',
    description:
      'RevenuePilot AI scans saved inquiry dates, quote ages, and completed job cycles when your workspace loads, surfacing undecided estimates and overdue repeat customers in one place.',
    metric: '48-hour stalled quote & repeat-cycle signals',
    spanClass: 'lg:col-span-7',
  },
  {
    number: '02.',
    title: '10-Language Customer Follow-Up Studio',
    description:
      'Generate natural customer follow-up drafts in English, Spanish, French, German, Portuguese, Arabic, Hindi, Italian, Japanese, and Tagalog while preserving exact customer names and quoted prices. Optional scheduled email requires separate provider setup and recipient consent.',
    metric: 'AI drafts + opt-in scheduled email follow-ups',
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
      'Both plans include customer lead tracking, AI briefings, 10-language follow-up drafts, and multi-device Cloud Firestore sync. Scheduled email follow-ups are an optional feature and only become available after the workspace owner configures a verified sender and required automation settings; each recipient must explicitly opt in and can unsubscribe. Choosing Annual ($190/year) saves $38 per year compared with paying $19 every month.',
  },
  {
    question: 'Do I need to sign in before viewing plans or starting checkout?',
    answer:
      'You can view plans publicly, but you must sign in before checkout. RevenuePilot links the subscription to your signed-in workspace so AI access can be managed securely.',
  },
  {
    question: 'How are billing, taxes, and invoices handled?',
    answer:
      'Checkout and billing are handled through Polar according to the configured product and payment settings. Applicable taxes, receipts, and invoice details are subject to Polar checkout and account configuration.',
  },
  {
    question: 'Can I cancel my subscription at any time?',
    answer:
      'Cancellation options and the end date of subscription access depend on the subscription and billing settings configured for the product. Review the terms presented during checkout.',
  },
];

const PricingView: React.FC<PricingViewProps> = ({
  isAuthenticated,
  onNavigateHome,
  onEnterDemoMode,
}) => {
  const [loadingPlan, setLoadingPlan] =
    useState<SubscriptionPlanInterval | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [billingStatus, setBillingStatus] = useState<{
    status: string;
    plan: string | null;
    entitled: boolean;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    customerId?: string | null;
  } | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadBillingStatus = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setBillingStatus(null);
        return;
      }

      const checkoutReturned = new URLSearchParams(window.location.search).has('checkout_id');
      const attempts = checkoutReturned ? 15 : 1;
      for (let attempt = 0; attempt < attempts && !cancelled; attempt += 1) {
        try {
          const token = await currentUser.getIdToken();
          const response = await fetch('/api/billing/status', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (response.ok) {
            const status = await response.json();
            if (!cancelled) setBillingStatus(status);
            if (status.entitled || !checkoutReturned) break;
          }
        } catch {
          if (!checkoutReturned) {
            if (!cancelled) setBillingStatus(null);
            break;
          }
        }
        if (attempt < attempts - 1 && !cancelled) {
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
      }
    };
    void loadBillingStatus();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const handleHomeLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>
  ) => {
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
    if (billingStatus?.entitled) {
      setCheckoutError('Your workspace already has an active plan. Use Manage billing to update it.');
      return;
    }
    const currentUser = auth.currentUser;
    if (!isAuthenticated || !currentUser) {
      window.location.assign('/login');
      return;
    }
    setLoadingPlan(plan);
    setCheckoutError(null);
    try {
      const token = await currentUser.getIdToken(true);
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ plan }),
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== 'string') {
        throw new Error(result.error || 'Could not start checkout.');
      }
      window.location.assign(result.url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Could not start checkout.');
      setLoadingPlan(null);
    }
  };

  const handleManageBilling = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      window.location.assign('/login');
      return;
    }
    setPortalLoading(true);
    setCheckoutError(null);
    try {
      const token = await currentUser.getIdToken(true);
      const response = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok || typeof result.url !== 'string') {
        throw new Error(result.error || 'Could not open billing management.');
      }
      window.location.assign(result.url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Could not open billing management.');
      setPortalLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={handleHomeLinkClick}
            className="font-display text-lg font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0"
          >
            RevenuePilot AI
          </a>

          <nav
            aria-label="Pricing Page Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#plans"
              className="hover:text-[#0B192C] whitespace-nowrap"
            >
              Plans
            </a>

            <a
              href="#capabilities"
              className="hover:text-[#0B192C] whitespace-nowrap"
            >
              Capabilities
            </a>

            <a
              href="#faq"
              className="hover:text-[#0B192C] whitespace-nowrap"
            >
              Billing FAQ
            </a>

            <a
              href="/"
              onClick={handleHomeLinkClick}
              className="hover:text-[#0B192C] whitespace-nowrap"
            >
              Workspace
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <a
              href="/"
              onClick={handleHomeLinkClick}
              className="min-h-[40px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg inline-flex items-center gap-2 whitespace-nowrap"
            >
              {isAuthenticated ? (
                <>
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Workspace</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </a>
          </div>
        </div>
      </header>

      {checkoutError && (
        <div role="alert" className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {checkoutError}
          </div>
        </div>
      )}

      {billingStatus && (billingStatus.entitled || billingStatus.customerId) && (
        <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-5">
          <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${billingStatus.entitled ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
            <div>
              <p className={`text-sm font-semibold ${billingStatus.entitled ? "text-emerald-900" : "text-amber-900"}`}>{billingStatus.entitled ? "Subscription active" : `Subscription status: ${billingStatus.status}`}</p>
              <p className={`mt-1 text-xs ${billingStatus.entitled ? "text-emerald-800" : "text-amber-800"}`}>
                {billingStatus.plan === 'annual' ? 'Annual plan' : billingStatus.plan === 'monthly' ? 'Monthly plan' : 'RevenuePilot plan'}
                {billingStatus.currentPeriodEnd ? ` · Current period ends ${new Date(billingStatus.currentPeriodEnd).toLocaleDateString()}` : ''}
                {billingStatus.cancelAtPeriodEnd ? ' · Scheduled to cancel at period end' : ''}
              </p>
            </div>
            <button type="button" onClick={handleManageBilling} disabled={portalLoading} className={`min-h-10 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${billingStatus.entitled ? "bg-emerald-800" : "bg-amber-700"}`}>
              {portalLoading ? 'Opening...' : 'Manage billing'}
            </button>
          </div>
        </section>
      )}

      <main className="flex-1">
        <section
          id="plans"
          className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-16 pb-14"
        >
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-emerald-700">
              RevenuePilot AI Subscriptions
            </p>

            <h1 className="mt-2 font-display text-[clamp(2.25rem,4vw,3.25rem)] font-bold tracking-tight text-[#0B192C] leading-[1.12]">
              Simple, transparent pricing for small service businesses.
            </h1>

            <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Recover undecided customer quotes, catch overdue repeat
              bookings, and automate consent-based email follow-ups alongside
              personalized AI drafts in one private workspace.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
            <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#0B192C]">
                      Monthly Plan
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                      Flexible month-to-month access for active service teams
                    </p>
                  </div>

                  <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                    Billed monthly
                  </span>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-[#0B192C]">
                    $19
                  </span>

                  <span className="text-sm font-medium text-slate-500">
                    USD / month
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-500 font-mono">
                  Renews monthly at $19 · Cancel renewal anytime
                </p>

                <ul className="mt-7 space-y-3.5 text-sm text-slate-700">
                  {PLAN_FEATURES.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-3"
                    >
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loadingPlan !== null || billingStatus?.entitled === true}
                  onClick={() => handleSelectPlan('monthly')}
                  className="w-full min-h-[46px] px-5 py-2.5 bg-[#0B192C] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                >
                  <span>
                    {loadingPlan === 'monthly'
                      ? 'Opening Checkout...'
                      : billingStatus?.entitled ? 'Plan Active — Manage Billing' : auth.currentUser ? 'Subscribe Monthly — $19/mo' : 'Sign in to Subscribe'}
                  </span>

                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>

            <article className="bg-[#0B192C] text-white border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-white/12">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white">
                      Annual Plan
                    </h2>

                    <p className="mt-1 text-sm text-slate-300">
                      Year-round pipeline tracking with 2 months free
                    </p>
                  </div>

                  <span className="font-mono text-xs font-semibold text-emerald-400 whitespace-nowrap">
                    Save $38/yr
                  </span>
                </div>

                <div className="mt-6 flex items-baseline gap-2">
                  <span className="font-mono text-4xl sm:text-5xl font-bold tracking-tight text-white">
                    $190
                  </span>

                  <span className="text-sm font-medium text-slate-300">
                    USD / year
                  </span>
                </div>

                <p className="mt-2 text-xs text-slate-300 font-mono">
                  Equivalent to $15.83/mo · Billed $190 annually · Cancel anytime
                </p>

                <ul className="mt-7 space-y-3.5 text-sm text-slate-200">
                  {PLAN_FEATURES.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-3"
                    >
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-white/12">
                <button
                  type="button"
                  disabled={loadingPlan !== null || billingStatus?.entitled === true}
                  onClick={() => handleSelectPlan('annual')}
                  className="w-full min-h-[46px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
                >
                  <span>
                    {loadingPlan === 'annual'
                      ? 'Opening Checkout...'
                      : billingStatus?.entitled ? 'Plan Active — Manage Billing' : auth.currentUser ? 'Subscribe Annually — $190/yr' : 'Sign in to Subscribe'}
                  </span>

                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 px-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />

              <span>
                Secure subscription checkout and tax invoicing powered by
                Polar. Prices listed in USD before applicable local tax.
              </span>
            </div>

            {onEnterDemoMode && (
              <button
                type="button"
                onClick={onEnterDemoMode}
                className="font-medium text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline"
              >
                Explore Interactive Demo Mode
              </button>
            )}
          </div>
        </section>

        <section
          id="capabilities"
          className="border-t border-slate-200 bg-white py-14 sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C]">
                Built for local service operations
              </h2>

              <p className="mt-2 text-sm sm:text-base text-slate-600">
                Every subscription includes the full RevenuePilot AI toolkit
                for cleaning companies, home maintenance teams, salons,
                repair shops, and appointment practices.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {CAPABILITY_BLOCKS.map((block) => (
                <div
                  key={block.number}
                  className={`${block.spanClass} bg-slate-50/70 border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4`}
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-emerald-700">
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

        <section
          id="faq"
          className="border-t border-slate-200 bg-slate-50 py-14 sm:py-16"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C]">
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

            <span className="font-mono">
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
              className="hover:text-slate-900 whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Workspace' : 'Workspace Sign In'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default PricingView;
