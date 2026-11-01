
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_PLACEHOLDER_BUSINESS_NAME } from '../data/samplePresets';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_LIMITS,
  SupportCategory,
  SubmittedSupportTicket,
  formatSupportSubmitError,
  submitSupportRequest,
} from '../lib/supportStore';

export interface SupportViewProps {
  userEmail?: string | null;
  defaultName?: string | null;
  defaultBusinessName?: string | null;
  isAuthenticated: boolean;
  onNavigate: (path: string) => void;
}

function resolveInitialName(rawName?: string | null): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed || trimmed === 'Account Owner' || trimmed === 'Owner') {
    return '';
  }
  return trimmed.slice(0, SUPPORT_LIMITS.nameMax);
}

function resolveInitialBusiness(rawBusiness?: string | null): string {
  const trimmed = (rawBusiness || '').trim();
  if (!trimmed || trimmed === DEFAULT_PLACEHOLDER_BUSINESS_NAME) {
    return '';
  }
  return trimmed.slice(0, SUPPORT_LIMITS.businessNameMax);
}

const SUPPORT_GUIDE_SECTIONS = [
  {
    number: '01.',
    title: 'Account & Workspace Access',
    description:
      'Need help signing in with Google, receiving your email verification link, resetting a password, or syncing leads across devices? Include the email address associated with your workspace.',
  },
  {
    number: '02.',
    title: 'Pipeline, Alerts & AI Follow-Up',
    description:
      'Questions about tracking quotes, 48-hour stalled quote alerts, recurring service cycles, CSV exports, or drafting follow-ups across supported languages.',
  },
  {
    number: '03.',
    title: 'Billing & Subscriptions',
    description:
      'For questions about Monthly ($19 USD/month) or Annual ($190 USD/year) plans, Polar subscription receipts, cancellations, or refund eligibility, select Billing & Subscriptions in the form or check the subscription link in your Polar confirmation email.',
  },
];

export const SupportView: React.FC<SupportViewProps> = ({
  userEmail,
  defaultName,
  defaultBusinessName,
  isAuthenticated,
  onNavigate,
}) => {
  const [name, setName] = useState(() => resolveInitialName(defaultName));
  const [nameEdited, setNameEdited] = useState(false);

  const [email, setEmail] = useState(() =>
    (userEmail || '').trim().slice(0, SUPPORT_LIMITS.emailMax)
  );
  const [emailEdited, setEmailEdited] = useState(false);

  const [businessName, setBusinessName] = useState(() =>
    resolveInitialBusiness(defaultBusinessName)
  );
  const [businessEdited, setBusinessEdited] = useState(false);

  const [category, setCategory] = useState<SupportCategory>(
    'Account & Workspace'
  );
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] =
    useState<SubmittedSupportTicket | null>(null);
  const [copiedTicketId, setCopiedTicketId] = useState(false);

  // Sync pre-filled email if Firebase Auth finishes restoring session after direct URL load / refresh
  useEffect(() => {
    const incomingEmail = (userEmail || '')
      .trim()
      .slice(0, SUPPORT_LIMITS.emailMax);
    if (incomingEmail && !emailEdited) {
      setEmail(incomingEmail);
    }
  }, [userEmail, emailEdited]);

  useEffect(() => {
    const incomingName = resolveInitialName(defaultName);
    if (incomingName && !nameEdited && !name.trim()) {
      setName(incomingName);
    }
  }, [defaultName, nameEdited, name]);

  useEffect(() => {
    const incomingBusiness = resolveInitialBusiness(defaultBusinessName);
    if (incomingBusiness && !businessEdited && !businessName.trim()) {
      setBusinessName(incomingBusiness);
    }
  }, [defaultBusinessName, businessEdited, businessName]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const saved = await submitSupportRequest({
        name,
        email,
        category,
        subject,
        message,
        businessName,
        sourcePath:
          typeof window !== 'undefined' ? window.location.pathname : '/support',
      });
      setSubmittedTicket(saved);
    } catch (err) {
      setErrorMessage(formatSupportSubmitError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReferenceId = async () => {
    if (!submittedTicket) return;
    try {
      await navigator.clipboard.writeText(submittedTicket.id);
      setCopiedTicketId(true);
      setTimeout(() => setCopiedTicketId(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = submittedTicket.id;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedTicketId(true);
      setTimeout(() => setCopiedTicketId(false), 2200);
    }
  };

  const handleStartAnotherRequest = () => {
    setSubmittedTicket(null);
    setErrorMessage(null);
    setSubject('');
    setMessage('');
    setCopiedTicketId(false);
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

          {/* Zone 2: 4 Concise Single-Line Navigation Links */}
          <nav
            aria-label="Support Page Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="/about"
              onClick={(e) => handleInternalLink(e, '/about')}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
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
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Terms
            </a>
            <a
              href="/contact-us"
              onClick={(e) => handleInternalLink(e, '/contact-us')}
              className="text-[#0B192C] font-semibold underline decoration-emerald-600 decoration-2 underline-offset-4 whitespace-nowrap shrink-0"
            >
              Contact Us
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <a
              href={isAuthenticated ? '/' : '/login'}
              onClick={(e) =>
                handleInternalLink(e, isAuthenticated ? '/' : '/login')
              }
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
        {/* Page Header */}
        <section className="bg-white border-b border-slate-200 py-10 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold text-emerald-700">
                RevenuePilot AI Customer Support
              </p>
              <h1 className="mt-2 font-display text-[clamp(2rem,3.6vw,3rem)] font-bold tracking-tight text-[#0B192C] leading-[1.14] text-balance">
                Contact Support
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                Send a question or technical report directly to our team. Both
                signed-in workspace owners and visitors evaluating RevenuePilot
                AI can submit a support request below without signing in first.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                <span>Stored securely in Cloud Firestore</span>
                <span aria-hidden="true">·</span>
                <span>Replies sent to your email address</span>
                {userEmail && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Signed in as {userEmail}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Main 2-Column Split: Support Form + Guidance */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Primary Column: Support Form or Stored Ticket Confirmation */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              {submittedTicket ? (
                <div role="status" aria-live="polite" className="space-y-6">
                  <div className="flex items-start gap-3.5 pb-5 border-b border-slate-100">
                    <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#0B192C]">
                        Support request received
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                        Your message has been securely recorded. Keep your
                        reference ID below for your records—we will follow up at{' '}
                        <span className="font-semibold text-slate-900">
                          {submittedTicket.email}
                        </span>
                        .
                      </p>
                    </div>
                  </div>

                  <dl className="divide-y divide-slate-100 text-sm">
                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <dt className="text-xs font-medium text-slate-500">
                        Reference ID
                      </dt>
                      <dd className="flex items-center gap-2.5">
                        <span className="font-mono tabular-nums font-semibold text-[#0B192C]">
                          {submittedTicket.id}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyReferenceId}
                          className="min-h-[30px] px-2.5 py-1 border border-slate-200 hover:bg-slate-50 rounded-md text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedTicketId ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              <span>Copy ID</span>
                            </>
                          )}
                        </button>
                      </dd>
                    </div>

                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <dt className="text-xs font-medium text-slate-500">
                        Topic
                      </dt>
                      <dd className="text-slate-900 font-medium">
                        {submittedTicket.category}
                      </dd>
                    </div>

                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <dt className="text-xs font-medium text-slate-500">
                        Subject
                      </dt>
                      <dd className="text-slate-900 font-medium break-words">
                        {submittedTicket.subject}
                      </dd>
                    </div>

                    <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <dt className="text-xs font-medium text-slate-500">
                        Submitted At
                      </dt>
                      <dd className="font-mono tabular-nums text-xs text-slate-600">
                        {new Date(
                          submittedTicket.submittedAtIso
                        ).toLocaleString()}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartAnotherRequest}
                      className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Submit Another Request
                    </button>
                    <a
                      href="/"
                      onClick={(e) => handleInternalLink(e, '/')}
                      className="min-h-[42px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <span>
                        {isAuthenticated
                          ? 'Back to Workspace'
                          : 'Return to Homepage'}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </a>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="pb-4 border-b border-slate-100">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B192C]">
                      Send a Support Message
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-slate-500">
                      Complete the fields below and we will reply to your email
                      address.
                    </p>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 leading-relaxed"
                    >
                      {errorMessage}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="support-name"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Your Name
                      </label>
                      <input
                        id="support-name"
                        type="text"
                        required
                        maxLength={SUPPORT_LIMITS.nameMax}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => {
                          setNameEdited(true);
                          setName(e.target.value);
                        }}
                        placeholder="Enter your name"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2 mb-1">
                        <label
                          htmlFor="support-email"
                          className="block text-xs font-medium text-slate-700"
                        >
                          Reply-To Email
                        </label>
                        {userEmail && !emailEdited && (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            Pre-filled from account
                          </span>
                        )}
                      </div>
                      <input
                        id="support-email"
                        type="email"
                        required
                        maxLength={SUPPORT_LIMITS.emailMax}
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          setEmailEdited(true);
                          setEmail(e.target.value);
                        }}
                        placeholder="you@business.com"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="support-category"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Support Topic
                      </label>
                      <select
                        id="support-category"
                        value={category}
                        onChange={(e) =>
                          setCategory(e.target.value as SupportCategory)
                        }
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        {SUPPORT_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="support-business"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Business Name{' '}
                        <span className="text-slate-400 font-normal">
                          (optional)
                        </span>
                      </label>
                      <input
                        id="support-business"
                        type="text"
                        maxLength={SUPPORT_LIMITS.businessNameMax}
                        autoComplete="organization"
                        value={businessName}
                        onChange={(e) => {
                          setBusinessEdited(true);
                          setBusinessName(e.target.value);
                        }}
                        placeholder="Your business or workspace name"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="support-subject"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Subject
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      minLength={SUPPORT_LIMITS.subjectMin}
                      maxLength={SUPPORT_LIMITS.subjectMax}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Short summary of your question or issue"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1">
                      <label
                        htmlFor="support-message"
                        className="block text-xs font-medium text-slate-700"
                      >
                        How can we help?
                      </label>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400">
                        {message.length} / {SUPPORT_LIMITS.messageMax}
                      </span>
                    </div>
                    <textarea
                      id="support-message"
                      required
                      rows={5}
                      minLength={SUPPORT_LIMITS.messageMin}
                      maxLength={SUPPORT_LIMITS.messageMax}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe what you were trying to do, any error message you saw, or your subscription question..."
                      className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-y"
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        Support submissions are isolated and never publicly
                        listed.
                      </span>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>
                        {submitting
                          ? 'Submitting Request...'
                          : 'Send Support Request'}
                      </span>
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Secondary Column: Support Topics & Self-Service Resources */}
            <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200/80">
              {SUPPORT_GUIDE_SECTIONS.map((item) => (
                <div key={item.number} className="p-6">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 shrink-0">
                      {item.number}
                    </span>
                    <h2 className="font-display text-base font-bold text-[#0B192C]">
                      {item.title}
                    </h2>
                  </div>
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}

              <div className="p-6 space-y-3">
                <h2 className="font-display text-sm font-bold text-[#0B192C]">
                  Self-Service Pages &amp; Policies
                </h2>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-700">
                  <a
                    href="/pricing"
                    onClick={(e) => handleInternalLink(e, '/pricing')}
                    className="text-emerald-700 hover:text-emerald-800 underline underline-offset-4 whitespace-nowrap"
                  >
                    Subscription Pricing
                  </a>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <a
                    href="/terms"
                    onClick={(e) => handleInternalLink(e, '/terms')}
                    className="hover:text-[#0B192C] underline underline-offset-4 whitespace-nowrap"
                  >
                    Terms of Service
                  </a>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <a
                    href="/privacy"
                    onClick={(e) => handleInternalLink(e, '/privacy')}
                    className="hover:text-[#0B192C] underline underline-offset-4 whitespace-nowrap"
                  >
                    Privacy Policy
                  </a>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <a
                    href="/refund"
                    onClick={(e) => handleInternalLink(e, '/refund')}
                    className="hover:text-[#0B192C] underline underline-offset-4 whitespace-nowrap"
                  >
                    Refund Policy
                  </a>
                </div>
              </div>

              {/* Business Email Support */}
              <div className="p-6 space-y-3">
                <h2 className="font-display text-sm font-bold text-[#0B192C]">
                  Business Email Support
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Contact our team directly:
                </p>
                <a
                  href="mailto:revenuepilotai.support@gmail.com"
                  className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 break-all"
                >
                  revenuepilotai.support@gmail.com
                </a>
              </div>
            </aside>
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
              Monthly: $19 USD/month · Annual: $190 USD/year
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href="/about"
              onClick={(e) => handleInternalLink(e, '/about')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Overview
            </a>
            <a
              href="/pricing"
              onClick={(e) => handleInternalLink(e, '/pricing')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Pricing
            </a>
            <a
              href="/support"
              onClick={(e) => handleInternalLink(e, '/support')}
              className="text-slate-900 font-semibold whitespace-nowrap"
            >
              Contact Support
            </a>
            <a
              href="/terms"
              onClick={(e) => handleInternalLink(e, '/terms')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Terms of Service
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleInternalLink(e, '/privacy')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <a
              href="/refund"
              onClick={(e) => handleInternalLink(e, '/refund')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Refund Policy
            </a>
            <a
              href={isAuthenticated ? '/' : '/login'}
              onClick={(e) =>
                handleInternalLink(e, isAuthenticated ? '/' : '/login')
              }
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
