import React from 'react';
import { ArrowLeft, ArrowRight, Briefcase } from 'lucide-react';

export type LegalDocumentType = 'terms' | 'privacy' | 'refund';

interface LegalPageViewProps {
  page: LegalDocumentType;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

interface LegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  closingParagraphs?: string[];
}

interface LegalDocumentSpec {
  route: string;
  shortLabel: string;
  title: string;
  effectiveDate: string;
  summary: string;
  sections: LegalSection[];
}

const LEGAL_DOCUMENTS: Record<LegalDocumentType, LegalDocumentSpec> = {
  terms: {
    route: '/terms',
    shortLabel: 'Terms of Service',
    title: 'Terms of Service',
    effectiveDate: 'October 29, 2026',
    summary:
      'These Terms of Service govern your access to and use of RevenuePilot AI, including workspace accounts, AI-assisted pipeline tools, and recurring Monthly ($19 USD per month) and Annual ($190 USD per year) subscription plans.',
    sections: [
      {
        id: 'overview',
        number: '01.',
        title: 'Service Overview & Acceptance of Terms',
        paragraphs: [
          'RevenuePilot AI ("RevenuePilot AI", "the Service", "we", "us", or "our") provides a web-based software-as-a-service (SaaS) workspace designed for service businesses to track customer inquiries, monitor stalled quotes and recurring service intervals, and generate AI-assisted business briefings and multilingual customer follow-ups.',
          'By registering for an account, purchasing a subscription, or accessing any part of RevenuePilot AI, you agree to be bound by these Terms of Service, together with our Privacy Policy and Refund Policy. If you do not agree to these terms, you must discontinue use of the Service.',
        ],
      },
      {
        id: 'accounts',
        number: '02.',
        title: 'Account Registration & Workspace Security',
        paragraphs: [
          'Access to a persistent RevenuePilot AI cloud workspace requires authentication through Google Sign-In or a verified email address and password via Firebase Authentication. Production security rules require email verification before reading or storing records in Cloud Firestore.',
          'You are responsible for maintaining the confidentiality of your sign-in credentials and for all activity conducted through your workspace. RevenuePilot AI also offers an optional Interactive Demo Mode that operates solely in temporary browser memory for evaluation purposes and does not store customer records in the cloud.',
        ],
      },
      {
        id: 'subscriptions',
        number: '03.',
        title: 'Subscription Plans, Billing & Merchant of Record',
        paragraphs: [
          'RevenuePilot AI is offered on two recurring subscription plans (prices listed in United States Dollars before applicable local taxes):',
        ],
        bullets: [
          'Monthly: $19 USD per month, billed on a recurring monthly basis.',
          'Annual: $190 USD per year, billed on a recurring annual basis (equivalent to two months free compared to monthly billing).',
          'Automatic Renewal: Unless you cancel before the end of your active billing cycle, your subscription automatically renews for the same billing interval ($19 USD per month for the Monthly plan or $190 USD per year for the Annual plan) using the payment method on file with Polar.',
        ],
        closingParagraphs: [
          'Our order process is conducted by our online reseller Polar.com. Polar.com is the Merchant of Record for all our orders. Polar provides all customer service inquiries for billing and handles returns, tax calculation (such as sales tax, VAT, or GST), and tax-compliant invoicing.',
        ],
      },
      {
        id: 'cancellation',
        number: '04.',
        title: 'Cancellation & Subscription Management',
        paragraphs: [
          'You may cancel your Monthly ($19 USD per month) or Annual ($190 USD per year) subscription at any time with no cancellation penalty. You can cancel directly using the subscription management link included in your Polar email receipt or invoice, or through Polar Buyer Support at the support link on your Polar receipt.',
          'When you cancel a subscription, automatic future renewals stop immediately, and your workspace access remains active through the end of the current paid billing period. Eligibility for refunds is governed by our Refund Policy at /refund.',
        ],
      },
      {
        id: 'customer-data',
        number: '05.',
        title: 'Customer Data Ownership & Acceptable Use',
        paragraphs: [
          'You retain full ownership of all business profile settings, customer lead records, quote amounts, service notes, and communication drafts that you enter into your RevenuePilot AI workspace. You can export your lead records to CSV or delete records from your workspace at any time.',
          'When using RevenuePilot AI, you agree to comply with all applicable laws and messaging regulations:',
        ],
        bullets: [
          'You confirm that you have lawful authority to store customer contact details. Before enabling scheduled email follow-ups, you must record the customer\\'s explicit permission to receive those emails. Customers can withdraw email permission through the unsubscribe link included in every automated follow-up email. You remain responsible for any manual SMS, WhatsApp, email, or phone communications you choose to send.',
          'You will not use the Service to generate or distribute unsolicited bulk spam, deceptive content, unlawful harassment, or malicious links.',
          'You will not attempt to probe, bypass, or interfere with Firebase Authentication, Cloud Firestore security rules, or server-side API authorization controls.',
        ],
      },
      {
        id: 'ai-features',
        number: '06.',
        title: 'AI-Generated Briefings, Playbooks & Message Drafts',
        paragraphs: [
          'RevenuePilot AI uses server-side AI models to generate Daily Executive Briefings, Opportunity Recovery Scans, Business Advisor recommendations, and multilingual customer follow-up drafts based on your workspace inputs.',
          'AI-generated outputs are provided strictly as operational and drafting assistance. They do not constitute legal, financial, tax, or compliance advice, nor do we guarantee specific sales conversions or revenue outcomes. You remain responsible for reviewing and verifying AI-generated drafts—including customer names, quoted prices, and language accuracy—before sending. Separately, scheduled email follow-ups are sent automatically only for leads you enable after recording explicit customer email permission; each automated email includes an unsubscribe link.',
        ],
      },
      {
        id: 'availability-liability',
        number: '07.',
        title: 'Service Availability, Warranties & Limitation of Liability',
        paragraphs: [
          'We work to keep RevenuePilot AI reliable and secure, but the Service is provided on an "as is" and "as available" basis without warranties of uninterrupted uptime or error-free operation. Planned maintenance or upstream cloud or AI provider outages may occasionally affect availability.',
          'To the maximum extent permitted by applicable law, RevenuePilot AI shall not be liable for indirect, incidental, consequential, or lost-profit damages arising out of your use of the Service, and total aggregate liability for any claim relating to the Service shall not exceed the subscription fees paid by you for the Service during the twelve (12) months preceding the claim.',
        ],
      },
      {
        id: 'changes-contact',
        number: '08.',
        title: 'Updates to These Terms & Inquiries',
        paragraphs: [
          'We may update these Terms of Service from time to time to reflect product improvements, security updates, or legal requirements. When changes are published, the Effective Date at the top of /terms will be updated.',
          'For billing, receipt, tax invoice, cancellation, or payment inquiries, please use the support link in your Polar email receipt or visit the support link on your Polar receipt. For general service inquiries, please use the account options available on the RevenuePilot AI website.',
        ],
      },
    ],
  },
  privacy: {
    route: '/privacy',
    shortLabel: 'Privacy Policy',
    title: 'Privacy Policy',
    effectiveDate: 'October 29, 2026',
    summary:
      'This Privacy Policy explains what data RevenuePilot AI collects, how customer lead pipelines and AI requests are isolated and processed, and how subscription billing ($19 USD per month and $190 USD per year) is handled by Polar as our Merchant of Record.',
    sections: [
      {
        id: 'scope',
        number: '01.',
        title: 'Scope of This Privacy Policy',
        paragraphs: [
          'RevenuePilot AI respects the privacy of business owners and the confidentiality of the customer pipelines they manage. This Privacy Policy describes how information is collected, used, stored, and protected when you visit our public pages (/pricing, /terms, /privacy, /refund), sign in, purchase a subscription, or use the RevenuePilot AI workspace.',
        ],
      },
      {
        id: 'data-collected',
        number: '02.',
        title: 'Information We Collect',
        paragraphs: [
          'We collect only the minimum information required to authenticate your account, synchronize your private workspace, process requested AI actions, and administer subscriptions:',
        ],
        bullets: [
          'Account & Authentication Information: Your email address, display/owner name, authentication provider identifier (Google Sign-In or Email/Password), and email verification status managed via Google Firebase Authentication.',
          'Workspace & Customer Pipeline Data: Business profile preferences (business name, service industry, country/region, currency, and default language) and the customer lead records you enter (names, phone numbers, email addresses, requested services, quoted values, pipeline stages, service dates, notes, and saved drafts).',
          'Subscription & Payment Information: Billing details—including payment card or payment method credentials, billing address, tax/VAT identifiers, and order history—are collected and processed directly by our Merchant of Record, Polar.com. RevenuePilot AI never receives or stores your full payment card numbers on our servers.',
          'Technical & Security Logs: Standard HTTP request metadata and cryptographic Firebase ID tokens used to verify authenticated requests and protect API endpoints against abuse.',
        ],
      },
      {
        id: 'how-used',
        number: '03.',
        title: 'How We Use Information',
        paragraphs: [
          'Information stored in RevenuePilot AI is used strictly to operate and secure the Service requested by you:',
        ],
        bullets: [
          'Authenticating your identity and enforcing strict per-account workspace isolation.',
          'Synchronizing your leads, pipeline metrics, and business settings across your signed-in devices in real time.',
          'Generating AI Daily Briefings, Opportunity Recovery Angles, Business Advisor recommendations, and multilingual follow-up drafts when you explicitly trigger those features.',
          'Sending scheduled email follow-ups only for leads you enable after recording explicit customer email permission, and honoring unsubscribe requests.',
          'Enabling subscription checkout, tax invoicing, renewal management, and refund handling through Polar.',
        ],
      },
      {
        id: 'ai-and-processors',
        number: '04.',
        title: 'AI Processing & Infrastructure Subprocessors',
        paragraphs: [
          'We do not sell, rent, or trade your personal information or your customer lead lists to third parties, advertisers, or data brokers. To deliver core functionality, RevenuePilot AI relies on trusted infrastructure providers:',
        ],
        bullets: [
          'Google Firebase (Authentication & Cloud Firestore): Provides user authentication and encrypted cloud database storage.',
          'Google Gemini API (Server-Side AI Generation): When you click to generate a briefing, opportunity scan, advisor response, or customer message, our backend transmits only the necessary workspace context and selected lead fields over encrypted HTTPS to the Google Gemini API to return your requested output. Server-side API keys are never exposed in client browsers.',
          'Resend (Automated Email Delivery): When you enable scheduled email follow-ups for a lead and record explicit customer permission, RevenuePilot sends the scheduled follow-up email through Resend. The recipient email address, customer name, service details, and message content are processed to deliver the email. Every automated email contains a signed unsubscribe link; an unsubscribe disables email permission for that lead.',
          'Polar.com (Merchant of Record): Processes subscription checkouts for the Monthly ($19 USD per month) and Annual ($190 USD per year) plans, tax compliance, receipts, cancellations, and refunds under Polar’s Privacy Policy.',
        ],
      },
      {
        id: 'tenant-isolation',
        number: '05.',
        title: 'Workspace Isolation & Security Controls',
        paragraphs: [
          'Every authenticated user workspace is stored under an isolated Cloud Firestore path scoped to that user’s unique Firebase UID. Production Firestore security rules verify both authentication ownership and email verification before permitting any read or write operation.',
          'All server-side AI endpoints (/api/ai/*) require a valid RS256-signed Firebase Bearer token verified against our Firebase project before processing requests. RevenuePilot AI does not use shared browser localStorage as a fallback for customer leads, ensuring another user on a shared computer cannot view your workspace data. Interactive Demo Mode runs strictly in temporary memory and is discarded when exited or refreshed.',
        ],
      },
      {
        id: 'retention-export',
        number: '06.',
        title: 'Data Retention, CSV Export & Deletion',
        paragraphs: [
          'Your workspace settings and customer lead records remain stored in Cloud Firestore for as long as you maintain your account so you can access your pipeline across devices.',
          'You have direct control over your stored records at all times: you may edit or permanently delete individual customer leads inside Lead Management, clear sample records, or download a complete CSV export of your lead pipeline from Workspace Settings.',
        ],
      },
      {
        id: 'cookies',
        number: '07.',
        title: 'Cookies & Essential Browser Storage',
        paragraphs: [
          'RevenuePilot AI uses essential browser storage required to maintain your authenticated Firebase session and loads Polar-hosted checkout pages on pricing and checkout views to enable secure subscription payment overlays and fraud prevention. We do not embed third-party behavioral advertising networks inside your workspace.',
        ],
      },
      {
        id: 'rights-updates',
        number: '08.',
        title: 'Your Privacy Rights & Policy Updates',
        paragraphs: [
          'Depending on your jurisdiction, you may have rights to access, correct, export, restrict, or delete personal data associated with your account. You can exercise access, correction, CSV export, and lead deletion directly within your workspace settings and pipeline views. For billing data inquiries processed by our Merchant of Record, you may contact Polar via your receipt or at the support link on your Polar receipt.',
          'We may revise this Privacy Policy periodically and will post the updated version at /privacy with an updated Effective Date.',
        ],
      },
    ],
  },
  refund: {
    route: '/refund',
    shortLabel: 'Refund Policy',
    title: 'Refund Policy',
    effectiveDate: 'October 29, 2026',
    summary:
      'Clear, transparent cancellation and refund terms for RevenuePilot AI Monthly ($19 USD per month) and Annual ($190 USD per year) subscriptions processed by Polar.',
    sections: [
      {
        id: 'merchant-of-record',
        number: '01.',
        title: 'Subscription Plans, Billing & Merchant of Record',
        paragraphs: [
          'All RevenuePilot AI subscriptions are offered under two recurring plans (prices listed in United States Dollars before applicable local taxes):',
        ],
        bullets: [
          'Monthly: $19 USD per month, billed on a recurring monthly basis.',
          'Annual: $190 USD per year, billed on a recurring annual basis.',
        ],
        closingParagraphs: [
          'All orders are billed and processed by Polar.com, our authorized Merchant of Record. Polar processes your payment, calculates applicable local taxes, issues itemized email receipts, and disburses approved refunds back to your original payment method.',
        ],
      },
      {
        id: 'fourteen-day-window',
        number: '02.',
        title: '14-Day Refund Window on Initial Subscriptions',
        paragraphs: [
          'We want you to evaluate RevenuePilot AI with confidence. If you purchase a new Monthly ($19 USD per month) or Annual ($190 USD per year) subscription and decide the Service is not the right fit for your business, you may request a full refund within 14 calendar days of your initial transaction date.',
          'Nothing in this Refund Policy limits or waives any mandatory statutory cancellation or consumer protection rights that apply to you under the laws of your country or region as administered by Polar.',
        ],
      },
      {
        id: 'cancellations-renewals',
        number: '03.',
        title: 'Subscription Cancellations & Renewal Charges',
        paragraphs: [
          'Both the Monthly ($19 USD per month) and Annual ($190 USD per year) plans renew automatically unless cancelled prior to the scheduled renewal date. You can cancel automatic renewal at any time with zero cancellation fees:',
        ],
        bullets: [
          'Cancelling Future Renewals: When you cancel before your next billing date, you will not be charged again, and your workspace remains accessible through the end of your current paid billing period.',
          'Unintended Renewal Charges: If an automatic renewal payment ($19 USD per month for Monthly or $190 USD per year for Annual) occurs and you submit a refund request within 14 calendar days of the renewal charge, or in the event of a duplicate charge or verified billing error, your request can be reviewed and refunded through Polar.',
          'Elapsed Periods Outside 14 Days: After the 14-day refund window has passed, payments for active or completed billing periods are non-refundable except where required by applicable law, and we do not issue partial or prorated credits for unused days remaining in a cancelled term.',
        ],
      },
      {
        id: 'how-to-request',
        number: '04.',
        title: 'How to Cancel or Request a Refund',
        paragraphs: [
          'Because Polar is our Merchant of Record, you can cancel a subscription or submit a refund request quickly without waiting on manual back-and-forth:',
        ],
        bullets: [
          'From Your Email Receipt: Open the payment confirmation or invoice email sent by Polar at the time of checkout and click the subscription management or buyer support link included in that receipt.',
          'Through Polar Buyer Support: Visit the support link on your Polar receipt and provide the email address used during checkout along with your Polar order or receipt number to cancel your subscription or request a refund.',
        ],
      },
      {
        id: 'settlement-timing',
        number: '05.',
        title: 'Refund Processing & Settlement Timing',
        paragraphs: [
          'Once a refund is approved and processed by Polar, recurring subscription billing for that order is ended and the refunded amount is returned to the original payment method used at checkout. Depending on your bank, card issuer, or payment provider, funds typically appear on your statement within 5 to 10 business days.',
        ],
      },
      {
        id: 'fair-use',
        number: '06.',
        title: 'Billing Disputes & Fair Use',
        paragraphs: [
          'If you notice an unrecognized or unexpected charge from Polar for RevenuePilot AI, please submit a request through the link in your Polar receipt or at the support link on your Polar receipt first so a refund can be processed promptly without bank chargeback delays. Accounts involved in payment fraud or repeated abuse of subscription refund cycles may be suspended.',
        ],
      },
    ],
  },
};

const POLICY_NAV_ITEMS: Array<{
  key: LegalDocumentType;
  label: string;
  path: string;
}> = [
  { key: 'terms', label: 'Terms of Service', path: '/terms' },
  { key: 'privacy', label: 'Privacy Policy', path: '/privacy' },
  { key: 'refund', label: 'Refund Policy', path: '/refund' },
];

export const LegalPageView: React.FC<LegalPageViewProps> = ({
  page,
  isAuthenticated,
  onNavigate,
}) => {
  const docSpec = LEGAL_DOCUMENTS[page];

  const handleInternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetPath: string
  ) => {
    if (
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onNavigate(targetPath);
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
            onClick={(e) => handleInternalLink(e, '/')}
            className="font-display text-lg font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md"
          >
            RevenuePilot AI
          </a>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav
            aria-label="Public Site Navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a
              href="/pricing"
              onClick={(e) => handleInternalLink(e, '/pricing')}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="/terms"
              onClick={(e) => handleInternalLink(e, '/terms')}
              className={`hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                page === 'terms'
                  ? 'text-[#0B192C] font-semibold underline decoration-emerald-600 decoration-2'
                  : ''
              }`}
            >
              Terms
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleInternalLink(e, '/privacy')}
              className={`hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                page === 'privacy'
                  ? 'text-[#0B192C] font-semibold underline decoration-emerald-600 decoration-2'
                  : ''
              }`}
            >
              Privacy
            </a>
            <a
              href="/refund"
              onClick={(e) => handleInternalLink(e, '/refund')}
              className={`hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
                page === 'refund'
                  ? 'text-[#0B192C] font-semibold underline decoration-emerald-600 decoration-2'
                  : ''
              }`}
            >
              Refunds
            </a>
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, '/')}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workspace
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, '/')}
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
        {/* Document Header */}
        <section className="bg-white border-b border-slate-200 py-10 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold text-emerald-700">
                RevenuePilot AI Legal &amp; Subscription Policies
              </p>
              <h1 className="mt-2 font-display text-[clamp(2rem,3.6vw,3rem)] font-bold tracking-tight text-[#0B192C] leading-[1.14] text-balance">
                {docSpec.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                <span>Effective {docSpec.effectiveDate}</span>
                <span aria-hidden="true">·</span>
                <span>Monthly: $19 USD per month</span>
                <span aria-hidden="true">·</span>
                <span>Annual: $190 USD per year</span>
              </div>
              <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                {docSpec.summary}
              </p>
            </div>

            {/* Mobile Policy Switcher */}
            <div
              role="navigation"
              aria-label="Legal Documents"
              className="mt-7 flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg w-fit lg:hidden"
            >
              {POLICY_NAV_ITEMS.map((item) => {
                const isActive = item.key === page;
                return (
                  <a
                    key={item.key}
                    href={item.path}
                    onClick={(e) => handleInternalLink(e, item.path)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white text-[#0B192C] font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* Main Policy Layout: Sidebar Navigation + Structured Sections */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Desktop Sticky Policy & Section Navigation */}
            <aside className="hidden lg:block lg:col-span-4 sticky top-24 space-y-6">
              <div>
                <p className="text-xs font-semibold text-slate-900 mb-2.5">
                  Legal Documents
                </p>
                <nav
                  aria-label="Policy Switcher"
                  className="space-y-1 border-b border-slate-200 pb-5"
                >
                  {POLICY_NAV_ITEMS.map((item) => {
                    const isActive = item.key === page;
                    return (
                      <a
                        key={item.key}
                        href={item.path}
                        onClick={(e) => handleInternalLink(e, item.path)}
                        className={`min-h-[38px] px-3 py-2 rounded-lg text-sm flex items-center justify-between transition-colors whitespace-nowrap ${
                          isActive
                            ? 'bg-[#0B192C] text-white font-medium'
                            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono text-xs opacity-75">
                          {item.path}
                        </span>
                      </a>
                    );
                  })}
                  <a
                    href="/pricing"
                    onClick={(e) => handleInternalLink(e, '/pricing')}
                    className="min-h-[38px] px-3 py-2 rounded-lg text-sm text-emerald-700 hover:bg-emerald-50 font-medium flex items-center justify-between transition-colors whitespace-nowrap"
                  >
                    <span>Subscription Pricing</span>
                    <span className="font-mono text-xs">/pricing</span>
                  </a>
                </nav>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-900 mb-2.5">
                  On This Page
                </p>
                <ul className="space-y-2 text-xs text-slate-600">
                  {docSpec.sections.map((sec) => (
                    <li key={sec.id}>
                      <a
                        href={`#${sec.id}`}
                        className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors inline-flex items-baseline gap-2 leading-snug"
                      >
                        <span className="font-mono tabular-nums text-emerald-700 shrink-0">
                          {sec.number}
                        </span>
                        <span>{sec.title}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>

            {/* Single-Elevation Policy Prose Container */}
            <article className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200/80">
              {docSpec.sections.map((sec) => (
                <div
                  key={sec.id}
                  id={sec.id}
                  className="p-6 sm:p-8 scroll-mt-24"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 shrink-0">
                      {sec.number}
                    </span>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B192C] leading-snug">
                      {sec.title}
                    </h2>
                  </div>

                  <div className="mt-3.5 space-y-3.5 text-[15px] text-slate-700 leading-relaxed max-w-[70ch]">
                    {sec.paragraphs.map((paragraph, idx) => (
                      <p key={idx}>{paragraph}</p>
                    ))}

                    {sec.bullets && sec.bullets.length > 0 && (
                      <ul className="pt-1 space-y-2.5 list-disc pl-5 text-slate-700">
                        {sec.bullets.map((bullet, bIdx) => (
                          <li key={bIdx} className="leading-relaxed">
                            {bullet}
                          </li>
                        ))}
                      </ul>
                    )}

                    {sec.closingParagraphs &&
                      sec.closingParagraphs.map((paragraph, cIdx) => (
                        <p key={`closing-${cIdx}`}>{paragraph}</p>
                      ))}
                  </div>
                </div>
              ))}
            </article>
          </div>
        </section>
      </main>

      {/* Consistent Public Website Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2.5">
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
              Monthly: $19 USD per month · Annual: $190 USD per year
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="/pricing"
              onClick={(e) => handleInternalLink(e, '/pricing')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Pricing
            </a>
            <a
              href="/terms"
              onClick={(e) => handleInternalLink(e, '/terms')}
              className={`underline-offset-4 hover:underline transition-colors whitespace-nowrap ${
                page === 'terms'
                  ? 'text-slate-900 font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              Terms of Service
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleInternalLink(e, '/privacy')}
              className={`underline-offset-4 hover:underline transition-colors whitespace-nowrap ${
                page === 'privacy'
                  ? 'text-slate-900 font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/refund"
              onClick={(e) => handleInternalLink(e, '/refund')}
              className={`underline-offset-4 hover:underline transition-colors whitespace-nowrap ${
                page === 'refund'
                  ? 'text-slate-900 font-semibold'
                  : 'hover:text-slate-900'
              }`}
            >
              Refund Policy
            </a>
            <a
              href="/"
              onClick={(e) => handleInternalLink(e, '/')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              {isAuthenticated ? 'Open Workspace' : 'Workspace Sign In'}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
