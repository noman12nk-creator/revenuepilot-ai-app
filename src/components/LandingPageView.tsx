import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  ChevronDown,
  Compass,
  Copy,
  Eye,
  Globe,
  MessageSquareText,
  Settings,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { DEFAULT_PRESET } from '../data/samplePresets';
import { LeadStage } from '../types';
import {
  computeDashboardMetrics,
  detectRevenueOpportunities,
  formatCurrency,
  formatRelativeDays,
} from '../utils/analytics';

interface LandingPageViewProps {
  userEmail?: string | null;
  userId?: string | null;
  isAuthenticated: boolean;
  onGetStarted: () => void;
  onSignIn: () => void;
  onEnterFullDemo: () => void;
  onNavigate: (path: string) => void;
}

type PreviewStep = 1 | 2 | 3 | 4;
type PreviewLanguage = 'English' | 'Spanish' | 'French';
type PreviewChannel = 'WhatsApp / SMS' | 'Email' | 'Call Script';
type SubscriptionPlanInterval = 'monthly' | 'annual';

const POLAR_CHECKOUT_URLS: Record<SubscriptionPlanInterval, string> = {
  monthly:
    'https://buy.polar.sh/polar_cl_4XvAhYKFJeSHDzk9gYrO1PnAMc8NijjoS1YjW1XJ4Vx',
  annual:
    'https://buy.polar.sh/polar_cl_018wvce7Fke1k4KQWYsq7eEKd2qLIViUjTZFH2YQhfm',
};

type ModuleKey =
  | 'dashboard'
  | 'opportunities'
  | 'leads'
  | 'followup'
  | 'advisor'
  | 'settings';

interface SampleDraftContent {
  subject: string;
  body: string;
  englishTranslation?: string;
}

function buildSamplePreviewDraft(params: {
  customerName: string;
  service: string;
  valueFormatted: string;
  stage: LeadStage;
  language: PreviewLanguage;
  channel: PreviewChannel;
}): SampleDraftContent {
  const { customerName, service, valueFormatted, stage, language, channel } =
    params;
  const businessName = DEFAULT_PRESET.settings.businessName;
  const ownerName = DEFAULT_PRESET.settings.ownerName;

  if (language === 'Spanish') {
    const emailSubject = `Seguimiento sobre ${service} — ${businessName}`;
    const body =
      channel === 'Call Script'
        ? `Hola ${customerName}, habla ${ownerName} de ${businessName}. Llamaba brevemente sobre su solicitud de ${service} (${valueFormatted}) para confirmar si prefiere horario esta semana por la mañana y responder cualquier duda.`
        : `Hola ${customerName}, le escribe ${ownerName} de ${businessName}. Quería dar seguimiento a su solicitud de ${service} (${valueFormatted}). Tenemos disponibilidad esta semana por la mañana si desea confirmar su cita o ajustar algún detalle.`;
    return {
      subject: emailSubject,
      body,
      englishTranslation: `Hi ${customerName}, this is ${ownerName} from ${businessName}. I wanted to follow up on your ${service} inquiry (${valueFormatted}). We have morning availability this week if you would like to confirm your appointment or adjust any details.`,
    };
  }

  if (language === 'French') {
    const emailSubject = `Suivi concernant votre demande — ${businessName}`;
    const body =
      channel === 'Call Script'
        ? `Bonjour ${customerName}, c’est ${ownerName} de ${businessName}. Je vous appelle au sujet de votre demande (${service}, ${valueFormatted}) afin de vérifier vos disponibilités cette semaine et répondre à vos questions.`
        : `Bonjour ${customerName}, ici ${ownerName} de ${businessName}. Je reviens vers vous concernant votre devis de ${valueFormatted} pour ${service}. Il nous reste deux créneaux cette semaine si vous souhaitez confirmer la date.`;
    return {
      subject: emailSubject,
      body,
      englishTranslation: `Hello ${customerName}, this is ${ownerName} from ${businessName}. I am following up regarding your ${valueFormatted} quote for ${service}. We still have two slots open this week if you would like to confirm the date.`,
    };
  }

  if (stage === LeadStage.Won) {
    return {
      subject: `Next scheduled service check-in — ${businessName}`,
      body:
        channel === 'Call Script'
          ? `Hi ${customerName}, this is ${ownerName} at ${businessName}. I noticed your regular ${service} (${valueFormatted}) is due for its next cycle and wanted to check if your usual day works this week.`
          : `Hi ${customerName}, this is ${ownerName} at ${businessName}. Your regular ${service} (${valueFormatted}) is due for its next scheduled visit—would you like us to pencil in your usual time slot this week?`,
    };
  }

  if (stage === LeadStage.New) {
    return {
      subject: `Your ${service} inquiry — ${businessName}`,
      body:
        channel === 'Call Script'
          ? `Hi ${customerName}, this is ${ownerName} from ${businessName} calling about your ${service} inquiry (${valueFormatted}). Do you prefer a Tuesday morning or Thursday afternoon window?`
          : `Hi ${customerName}, thanks for reaching out to ${businessName} about ${service} (${valueFormatted}). We have Tuesday morning or Thursday afternoon open—let me know which works best for you.`,
    };
  }

  return {
    subject: `Checking in on your ${service} estimate — ${businessName}`,
    body:
      channel === 'Call Script'
        ? `Hi ${customerName}, this is ${ownerName} with ${businessName}. I wanted to check in on the ${valueFormatted} estimate we sent for ${service} and see if you had any questions about the scope or timing.`
        : `Hi ${customerName}, ${ownerName} here from ${businessName}. Just checking in on the ${valueFormatted} estimate we shared for ${service}. Let me know if you want to adjust anything or hold a slot for next week.`,
  };
}

const VERIFIED_PLAN_FEATURES = [
'Secure private workspace for your verified business account',
  'Lead & quote pipeline tracking (New, Contacted, Quoted, Won, Lost) with CSV export',
  'Rule-based detection for new inquiries, 48-hour stalled quotes, and overdue repeat visits',
  'AI Follow-Up Studio across 10 languages for WhatsApp / SMS, Email, and Call Scripts',
  'On-demand AI Daily Briefings, Opportunity Recovery Hooks, and AI Business Advisor Q&A',
  'Multi-currency support (USD plus 10 international currencies) across desktop and mobile web',
];

const WORKSPACE_MODULES: Array<{
  key: ModuleKey;
  number: string;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  capabilities: string[];
  workflowNote: string;
}> = [
  {
    key: 'dashboard',
    number: '01.',
    label: 'Dashboard',
    title: 'Business Overview & Daily Briefing',
    icon: BarChart3,
    summary:
      'See open leads, pending follow-ups, recoverable pipeline value, and closed-won revenue on one screen without digging through spreadsheets.',
    capabilities: [
      'Four primary metrics: Total Leads, Pending Follow-Ups, Potential Revenue, and Won Customers.',
      'Interactive Booked Revenue vs. Recoverable Pipeline bar chart across 30 Days, Quarter, and 6 Months.',
      'Stage-by-stage breakdown that filters your lead list in one click.',
      'On-demand Live AI Briefing summarizing your next 30-minute follow-up focus.',
    ],
    workflowNote:
      'Metrics calculate automatically from the leads you log. Live AI Briefings run on demand when clicked by a signed-in user.',
  },
  {
    key: 'opportunities',
    number: '02.',
    label: 'Opportunities',
    title: 'Revenue Opportunities Queue',
    icon: TrendingUp,
    summary:
      'Identify existing inquiries, undecided quotes, and repeat customers that may deserve a timely check-in based on your recorded contact and service dates.',
    capabilities: [
      'Flags five categories: New Inquiries, Stalled Quotes (48h+ idle), Recurring Gaps, Pending Check-Ins, and Win-Back candidates.',
      'Filter tabs let you isolate stalled estimates or overdue repeat bookings immediately.',
      'Optional AI Recovery Hooks generate tailored outreach angles and timing suggestions per customer.',
      'One-click handoff opens AI Follow-Up Studio pre-filled with that customer and goal.',
    ],
    workflowNote:
      'Opportunity detection runs automatically on your logged dates; marking a lead contacted or sending outreach stays under your manual control.',
  },
  {
    key: 'leads',
    number: '03.',
    label: 'Leads',
    title: 'Structured Lead & Customer Pipeline',
    icon: Users,
    summary:
      'Store every inquiry, quote value, customer note, preferred language, and recurring service interval in a clean, searchable table and mobile list.',
    capabilities: [
      'Add and edit customer contact info, service descriptions, quote amounts, lead sources, and notes.',
      'Update pipeline stages (New, Contacted, Quoted, Won, Lost) inline from desktop or mobile.',
      'Set optional recurring intervals (such as 14, 30, or 90 days) on repeat customers.',
      'Search across names, notes, phones, or emails, sort by value or recency, and export to CSV anytime.',
    ],
    workflowNote:
      'Leads are added and updated directly by you in your workspace; RevenuePilot AI does not scrape external inboxes.',
  },
  {
    key: 'followup',
    number: '04.',
    label: 'Follow-Up',
    title: 'Multilingual AI Follow-Up Studio',
    icon: MessageSquareText,
    summary:
      'Prepare clear, polite customer follow-ups tailored to the customer’s requested service, quote amount, channel, and preferred language.',
    capabilities: [
      'Supports 10 languages: English, Spanish, French, German, Portuguese, Arabic, Hindi, Italian, Japanese, and Tagalog.',
      'Three message formats: WhatsApp / SMS, Email (with subject line), and Phone Call Script.',
      'Includes a separate English verification translation whenever drafting in a non-English language.',
      'Editable message composer with word count, Copy Message button, and Save Draft & Log Contact.',
    ],
    workflowNote:
      'Manual review mode: messages are never sent automatically. You edit and copy the final text into your own email, SMS, or WhatsApp app.',
  },
  {
    key: 'advisor',
    number: '05.',
    label: 'AI Advisor',
    title: 'AI Business Advisor & Playbooks',
    icon: Compass,
    summary:
      'Review practical sales habits and ask operational questions grounded in your current win rate, average booking value, and open quotes.',
    capabilities: [
      'Displays live funnel indicators: Win Rate, Average Booking, Stalled Quotes, and Overdue Repeat Gaps.',
      'Includes structured operational playbooks for Speed-to-Lead, Quote Conversion, and Recurring Retention.',
      'Custom Q&A input lets signed-in owners ask specific questions about quote timing or follow-up routines.',
    ],
    workflowNote:
      'Recommendations are operational guidance generated from your workspace inputs—not automated actions or financial guarantees.',
  },
  {
    key: 'settings',
    number: '06.',
    label: 'Settings',
    title: 'Business Profile, Localization & Data Control',
    icon: Settings,
    summary:
      'Configure your workspace for US or international operations while keeping sample demo data strictly separated from your real account.',
    capabilities: [
      'Set your business name, owner/sender name, service industry, and country/region.',
      'Choose from 11 currencies (USD, EUR, GBP, CAD, AUD, AED, INR, SGD, JPY, BRL, MXN) and 10 default languages.',
      'Download a complete CSV export of your customer pipeline at any time.',
      'Launch or exit temporary in-memory Demo Mode without modifying your Cloud Firestore records.',
    ],
    workflowNote:
      'New accounts start clean with zero sample leads; changes sync across signed-in devices via Cloud Firestore.',
  },
];

const AUDIENCE_SEGMENTS = [
  {
    number: '01.',
    title: 'Residential & Commercial Cleaning',
    examples: 'Move-out deep cleans, office sanitation, bi-weekly home upkeep',
    description:
      'Keep track of incoming quote requests alongside 14-day or 30-day recurring service schedules, and prepare client replies in English, Spanish, Portuguese, or French.',
    spanClass: 'lg:col-span-6',
  },
  {
    number: '02.',
    title: 'Home Maintenance & Local Trades',
    examples: 'HVAC tune-ups, plumbing estimates, exterior wash, handyman jobs',
    description:
      'Log itemized estimates after site visits so quotes sitting unanswered after 48 hours stay visible for a polite follow-up check-in.',
    spanClass: 'lg:col-span-6',
  },
  {
    number: '03.',
    title: 'Salons, Studios & Personal Care',
    examples: 'Consultation packages, bridal quotes, 4-to-8-week repeat visits',
    description:
      'Record preferred client languages, package estimates, and target rebooking intervals so past clients due for their next appointment are easy to review.',
    spanClass: 'lg:col-span-4',
  },
  {
    number: '04.',
    title: 'Repair & Technical Services',
    examples: 'Appliance diagnostics, commercial equipment maintenance',
    description:
      'Track diagnostic inquiries, parts-and-labor quotes, and quarterly preventative maintenance cycles in one searchable workspace.',
    spanClass: 'lg:col-span-4',
  },
  {
    number: '05.',
    title: 'Appointment-Based Small Businesses',
    examples: 'Local consultations, mobile services, independent specialists',
    description:
      'Built for US and international small teams that handle inquiries across phone, text, WhatsApp, and email without needing a complex enterprise CRM.',
    spanClass: 'lg:col-span-4',
  },
];

const FAQ_ENTRIES = [
  {
    question: 'What does RevenuePilot AI do?',
    answer:
      'RevenuePilot AI is a web-based workspace that helps small businesses organize customer leads, identify inquiries or quotes that may need attention, prepare personalized follow-up messages across 10 languages, and review on-demand AI briefings and operational recommendations.',
  },
  {
    question: 'Who is it designed for?',
    answer:
      'It is designed for owner-operators and small service businesses in the United States and internationally—such as cleaning companies, home maintenance contractors, salons, repair shops, and appointment-based services—that manage quotes and repeat customer check-ins. Workspaces support USD along with 10 additional international currencies.',
  },
  {
    question: 'How does the AI assistance work?',
    answer:
      'When a signed-in user with a verified account clicks to generate a follow-up draft, daily briefing, opportunity hook, or advisor response, our server sends the workspace profile and selected lead context over HTTPS to the Google Gemini API and returns structured suggestions. API keys remain strictly on the server, and messages are never sent automatically—you always review, edit, and copy drafts yourself.',
  },
  {
    question: 'What happens after signup?',
    answer:
      'You can create an account with Google Sign-In or with your work email and password via Firebase Authentication. Email/password accounts receive a verification email first; once verified, you open a clean, empty Cloud Firestore workspace with zero preloaded demo customers where you can enter your business details and add your first lead.',
  },
  {
    question: 'What does each plan include?',
    answer:
      'Both the Monthly ($19/month) and Annual ($190/year) plans include full access to every RevenuePilot AI workspace feature: lead and quote tracking, rule-based opportunity detection, 10-language AI follow-up drafting, live AI daily briefings, the AI Business Advisor, multi-device Cloud Firestore sync, and CSV export.',
  },
  {
    question: 'How can users contact support?',
    answer:
      'You can submit product, account, or technical questions directly through our Contact Support page at /contact-us (or /support)—accessible to both signed-in workspace owners and logged-out visitors. Subscription billing, receipts, tax invoices, cancellations, and refund requests are handled through Polar using the subscription management link provided with your purchase. Full subscription, privacy, and refund terms are publicly available at /terms, /privacy, and /refund.',
    actionLabel: 'Contact Us',
    actionPath: '/contact-us',
  },
  {
    question: 'How is customer data handled?',
    answer:
      'Each authenticated account stores its workspace settings and customer leads in an isolated Cloud Firestore path scoped to that user’s unique Firebase UID, protected by security rules requiring authentication and email verification. Server-side AI endpoints verify your Firebase ID token before processing requests, shared browser localStorage is not used for leads, and you can export your pipeline to CSV or delete records anytime.',
  },
];

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  isAuthenticated,
  onGetStarted,
  onSignIn,
  onEnterFullDemo,
  onNavigate,
}) => {
  // Real computed sample data from DEFAULT_PRESET (strictly demo data, clearly labeled)
  const sampleSettings = DEFAULT_PRESET.settings;
  const sampleLeads = useMemo(() => DEFAULT_PRESET.buildLeads(), []);
  const sampleOpportunities = useMemo(
    () => detectRevenueOpportunities(sampleLeads),
    [sampleLeads]
  );
  const sampleMetrics = useMemo(
    () => computeDashboardMetrics(sampleLeads, sampleOpportunities),
    [sampleLeads, sampleOpportunities]
  );

  // Section 2: 30-Second Interactive Product Preview state
  const [previewStep, setPreviewStep] = useState<PreviewStep>(1);
  const [previewStageFilter, setPreviewStageFilter] = useState<
    'All' | LeadStage.New | LeadStage.Quoted | LeadStage.Won
  >('All');
  const [selectedSampleLeadId, setSelectedSampleLeadId] = useState<string>(
    sampleLeads[0]?.id || 'sample-cl-1'
  );
  const [previewLanguage, setPreviewLanguage] =
    useState<PreviewLanguage>('English');
  const [previewChannel, setPreviewChannel] =
    useState<PreviewChannel>('WhatsApp / SMS');
  const [customDraftText, setCustomDraftText] = useState<string | null>(null);
  const [copiedSample, setCopiedSample] = useState(false);

  // Section 4: Product in Action module tab state
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  // Section 6: Polar hosted checkout state (preserves live Polar checkout URLs)
  const [loadingPlan, setLoadingPlan] =
    useState<SubscriptionPlanInterval | null>(null);

  // Section 7: FAQ accordion state
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  useEffect(() => {
    const handlePageShow = () => setLoadingPlan(null);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  const selectedSampleLead = useMemo(
    () =>
      sampleLeads.find((l) => l.id === selectedSampleLeadId) || sampleLeads[0],
    [sampleLeads, selectedSampleLeadId]
  );

  const generatedSampleDraft = useMemo(() => {
    if (!selectedSampleLead) {
      return { subject: '', body: '' };
    }
    return buildSamplePreviewDraft({
      customerName: selectedSampleLead.name,
      service: selectedSampleLead.service,
      valueFormatted: formatCurrency(
        selectedSampleLead.estimatedValue,
        sampleSettings
      ),
      stage: selectedSampleLead.stage,
      language: previewLanguage,
      channel: previewChannel,
    });
  }, [selectedSampleLead, sampleSettings, previewLanguage, previewChannel]);

  const displayedSampleMessage =
    customDraftText !== null ? customDraftText : generatedSampleDraft.body;

  const filteredPreviewLeads = useMemo(() => {
    const subset = sampleLeads.slice(0, 6);
    if (previewStageFilter === 'All') return subset;
    return subset.filter((l) => l.stage === previewStageFilter);
  }, [sampleLeads, previewStageFilter]);

  const scrollToSection = (sectionId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleExploreDemoClick = (targetLeadId?: string, step: PreviewStep = 1) => {
    if (targetLeadId) {
      const target = sampleLeads.find((l) => l.id === targetLeadId);
      setSelectedSampleLeadId(targetLeadId);
      setCustomDraftText(null);
      if (target) {
        if (target.preferredLanguage === 'Spanish') {
          setPreviewLanguage('Spanish');
        } else if (target.preferredLanguage === 'French') {
          setPreviewLanguage('French');
        } else {
          setPreviewLanguage('English');
        }
      }
    }
    setPreviewStep(step);
    scrollToSection('product-preview');
  };

  const handleSelectSampleLeadForDraft = (leadId: string) => {
    const target = sampleLeads.find((l) => l.id === leadId);
    setSelectedSampleLeadId(leadId);
    setCustomDraftText(null);
    if (target) {
      if (target.preferredLanguage === 'Spanish') {
        setPreviewLanguage('Spanish');
      } else if (target.preferredLanguage === 'French') {
        setPreviewLanguage('French');
      } else {
        setPreviewLanguage('English');
      }
    }
    setPreviewStep(3);
  };

  const handleCopySampleDraft = async () => {
    try {
      await navigator.clipboard.writeText(displayedSampleMessage);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = displayedSampleMessage;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 2200);
    }
  };

  const handleRouteLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string
  ) => {
    if (
      e.button === 0 &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.shiftKey &&
      !e.altKey
    ) {
      e.preventDefault();
      onNavigate(path);
    }
  };

  const handleSelectPlan = (plan: SubscriptionPlanInterval) => {
    setLoadingPlan(plan);
    window.location.assign(POLAR_CHECKOUT_URLS[plan]);
  };

  const currentModule =
    WORKSPACE_MODULES.find((m) => m.key === activeModule) ||
    WORKSPACE_MODULES[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Single Row, 3 Zones Separated by gap-8 */}
      <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => handleRouteLink(e, '/')}
            className="font-display text-lg font-bold tracking-tight text-[#0B192C] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-md"
          >
            RevenuePilot AI
          </a>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#product-preview"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('product-preview');
              }}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Preview
            </a>
            <a
              href="#product-in-action"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('product-in-action');
              }}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Product
            </a>
            <a
              href="#pricing"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('pricing');
              }}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('faq');
              }}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <a
              href="/contact-us"
              onClick={(e) => handleRouteLink(e, '/contact-us')}
              className="hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact Us
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action (+ Compact Sign-In Utility When Logged Out) */}
          <div className="flex items-center gap-4 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="min-h-[40px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Open Dashboard</span>
              </button>
            ) : (
              <>
                <a
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    onSignIn();
                  }}
                  className="hidden sm:inline-flex text-sm font-medium text-slate-600 hover:text-[#0B192C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </a>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="min-h-[40px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* SECTION 1: HERO — FIRST SCREEN */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 lg:pt-18 pb-14 sm:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Proposition Column */}
              <div className="lg:col-span-5 space-y-6">
                <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                  Lead &amp; Follow-Up Workspace for Small Businesses
                </p>

                <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold tracking-tight text-[#0B192C] leading-[1.08] text-balance">
                 Turn More Leads Into Customers — Without Losing Track of Follow-Ups.
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                 Stop juggling customer inquiries, quotes, and follow-ups across scattered
messages and spreadsheets. Keep every lead organized, spot opportunities
that need attention, and prepare personalized AI follow-ups in minutes.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleExploreDemoClick(undefined, 1)}
                    className="min-h-[46px] px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                  >
                    <span>Explore the Demo</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="min-h-[46px] px-6 py-3 bg-white hover:bg-slate-50 text-[#0B192C] border border-slate-300 text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B192C] focus-visible:ring-offset-2"
                  >
                    <span>Get Started</span>
                  </button>
                </div>

                <div className="pt-1 space-y-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>USD &amp; 10 currencies</span>
                    <span aria-hidden="true">·</span>
                    <span>10 follow-up languages</span>
                    <span aria-hidden="true">·</span>
                    <span>Manual review before sending</span>
                  </div>
                  <p className="md:hidden flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {!isAuthenticated && (
                      <>
                        <span>
                          Already have a workspace?{' '}
                          <a
                            href="/login"
                            onClick={(e) => {
                              e.preventDefault();
                              onSignIn();
                            }}
                            className="font-semibold text-[#0B192C] underline underline-offset-4"
                          >
                            Sign in
                          </a>
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <a
                      href="/contact-us"
                      onClick={(e) => handleRouteLink(e, '/contact-us')}
                      className="font-semibold text-emerald-700 underline underline-offset-4"
                    >
                      Contact Us
                    </a>
                  </p>
                </div>
              </div>

              {/* Right Column: Accurate Representation of Real RevenuePilot AI Interface */}
              <div className="lg:col-span-7">
                <div
                  aria-label="RevenuePilot AI Dashboard Interface Preview"
                  className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
                >
                  {/* Browser / Workspace Context Bar */}
                  <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700 truncate">
                      {sampleSettings.businessName} / Dashboard
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      Sample Demo Data · {sampleSettings.currencyCode}
                    </span>
                  </div>

                  {/* Authentic Split Sidebar + Workspace Canvas */}
                  <div className="grid grid-cols-1 sm:grid-cols-12">
                    {/* Compact Navy Sidebar Mirroring Layout.tsx */}
                    <div className="hidden sm:flex sm:col-span-4 bg-[#0B192C] text-slate-300 p-3.5 flex-col justify-between">
                      <div className="space-y-1">
                        <div className="px-2.5 py-2 flex items-center gap-2 border-b border-white/10 mb-2">
                          <span className="w-6 h-6 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <Briefcase className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-display text-xs font-bold text-white truncate">
                            RevenuePilot AI
                          </span>
                        </div>

                        <div className="px-2.5 py-1.5 rounded-md bg-white/12 text-white text-xs font-medium flex items-center gap-2">
                          <BarChart3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">Dashboard</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleExploreDemoClick(undefined, 2)}
                          className="w-full px-2.5 py-1.5 rounded-md hover:bg-white/8 text-left text-xs text-slate-300 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <TrendingUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">Opportunities</span>
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-emerald-300">
                            {sampleOpportunities.length}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExploreDemoClick(undefined, 1)}
                          className="w-full px-2.5 py-1.5 rounded-md hover:bg-white/8 text-left text-xs text-slate-300 flex items-center justify-between gap-2 transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">Leads</span>
                          </span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {sampleMetrics.totalLeads}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExploreDemoClick(undefined, 3)}
                          className="w-full px-2.5 py-1.5 rounded-md hover:bg-white/8 text-left text-xs text-slate-300 flex items-center gap-2 transition-colors"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">AI Follow-Up</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExploreDemoClick(undefined, 4)}
                          className="w-full px-2.5 py-1.5 rounded-md hover:bg-white/8 text-left text-xs text-slate-300 flex items-center gap-2 transition-colors"
                        >
                          <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">AI Advisor</span>
                        </button>
                      </div>

                      <div className="pt-3 border-t border-white/10 px-2 text-[11px] text-slate-400">
                        <p className="text-white font-medium truncate">
                          {sampleSettings.businessName}
                        </p>
                        <p className="truncate">Demo Mode Preview</p>
                      </div>
                    </div>

                    {/* Main Dashboard Preview Surface Mirroring DashboardView.tsx */}
                    <div className="sm:col-span-8 p-4 sm:p-5 space-y-4 bg-white">
                      {/* 4-Metric Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-4 border-b border-slate-100">
                        <div>
                          <p className="text-[11px] text-slate-500">Total Leads</p>
                          <p className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#0B192C]">
                            {sampleMetrics.totalLeads}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Follow-Ups</p>
                          <p className="mt-0.5 font-mono tabular-nums text-lg font-bold text-amber-700">
                            {sampleMetrics.pendingFollowUps}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Open Pipeline</p>
                          <p className="mt-0.5 font-mono tabular-nums text-lg font-bold text-emerald-700">
                            {formatCurrency(
                              sampleMetrics.potentialRevenue,
                              sampleSettings
                            )}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Won Clients</p>
                          <p className="mt-0.5 font-mono tabular-nums text-lg font-bold text-[#0B192C]">
                            {sampleMetrics.wonCustomers}
                          </p>
                        </div>
                      </div>

                      {/* Priority Follow-Up Queue from Actual Sample Dataset */}
                      <div>
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-semibold text-[#0B192C]">
                            Priority Follow-Ups
                          </span>
                          <span className="text-slate-400">
                            Click Draft to preview
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100">
                          {sampleOpportunities.slice(0, 3).map((opp) => (
                            <div
                              key={opp.id}
                              className="py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  {opp.lead.name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {opp.categoryLabel} · {opp.lead.service}
                                </p>
                              </div>
                              <div className="flex items-center gap-2.5 shrink-0">
                                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                                  {formatCurrency(
                                    opp.recoverableRevenue,
                                    sampleSettings
                                  )}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleExploreDemoClick(opp.lead.id, 3)
                                  }
                                  className="min-h-[30px] px-2.5 py-1 bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-800 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap"
                                >
                                  Draft
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Next 30-Minute Focus Strip */}
                      <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                        <strong className="font-semibold text-[#0B192C]">
                          Next Action Focus:
                        </strong>{' '}
                        Follow up with {sampleOpportunities[0]?.lead.name} (
                        {formatCurrency(
                          sampleOpportunities[0]?.recoverableRevenue || 0,
                          sampleSettings
                        )}{' '}
                        quote) and reply to new inquiry in Spanish.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: 30-SECOND PRODUCT PREVIEW */}
        <section
          id="product-preview"
          className="scroll-mt-16 bg-slate-50 border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                  30-Second Interactive Walkthrough · Sample Demo Data
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                  Preview the Real Four-Step Follow-Up Workflow
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Click through an interactive preview powered by fictional sample
                  records from {sampleSettings.businessName}. Understandable on
                  mobile or desktop without audio or login.
                </p>
              </div>

              <p className="text-xs text-slate-500 font-mono tabular-nums">
                Step {previewStep} of 4 · Fictional sample data only
              </p>
            </div>

            {/* Interactive 4-Step Segmented Tabs */}
            <div className="mt-7 overflow-x-auto pb-1">
              <div
                role="tablist"
                aria-label="30-Second Product Walkthrough Steps"
                className="inline-flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl min-w-full sm:min-w-0"
              >
                {(
                  [
                    { step: 1 as const, label: '1. Review Leads' },
                    { step: 2 as const, label: '2. Spot Attention Needed' },
                    { step: 3 as const, label: '3. Prepare Follow-Up' },
                    { step: 4 as const, label: '4. AI Recommendations' },
                  ] as const
                ).map((item) => {
                  const active = previewStep === item.step;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPreviewStep(item.step)}
                      className={`min-h-[40px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0B192C] text-white shadow-2xs'
                          : 'text-slate-700 hover:text-[#0B192C]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single-Elevation Walkthrough Viewport */}
            <div className="mt-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              {/* Top Demo Label Strip */}
              <div className="px-5 sm:px-6 py-3.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span>
                  <strong className="font-semibold text-slate-900">
                    Demo Dataset:
                  </strong>{' '}
                  {sampleSettings.businessName} ({sampleSettings.industry} ·{' '}
                  {sampleSettings.country})
                </span>
                <span>No private customer data is displayed</span>
              </div>

              {/* STEP 1: ORGANIZE / REVIEW LEADS */}
              {previewStep === 1 && (
                <div className="p-5 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#0B192C]">
                        Step 1: Organize &amp; Review Customer Leads
                      </h3>
                      <p className="mt-0.5 text-sm text-slate-600">
                        Keep inquiries, quoted estimates, preferred languages, and
                        repeat service intervals in one clear list.
                      </p>
                    </div>

                    <div
                      role="group"
                      aria-label="Filter sample leads by stage"
                      className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
                    >
                      {(
                        [
                          'All',
                          LeadStage.New,
                          LeadStage.Quoted,
                          LeadStage.Won,
                        ] as const
                      ).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setPreviewStageFilter(st)}
                          className={`min-h-[32px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            previewStageFilter === st
                              ? 'bg-white text-[#0B192C] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                    {filteredPreviewLeads.map((lead) => (
                      <div
                        key={lead.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {lead.name}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {lead.service}
                          </p>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Stage: {lead.stage} · {lead.preferredLanguage} ·{' '}
                            {lead.source} · Last contact{' '}
                            {formatRelativeDays(lead.lastContactedAt)}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <span className="font-mono tabular-nums text-sm font-semibold text-[#0B192C]">
                            {formatCurrency(lead.estimatedValue, sampleSettings)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectSampleLeadForDraft(lead.id)
                            }
                            className="min-h-[36px] px-3 py-1.5 border border-slate-200 hover:border-emerald-600 hover:text-emerald-700 text-slate-700 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            Prepare Follow-Up
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 2: IDENTIFY A LEAD REQUIRING ATTENTION */}
              {previewStep === 2 && (
                <div className="p-5 sm:p-7 space-y-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#0B192C]">
                      Step 2: Identify Leads Requiring Attention
                    </h3>
                    <p className="mt-0.5 text-sm text-slate-600">
                      RevenuePilot AI checks contact timestamps and repeat service
                      intervals to highlight unanswered inquiries, 48-hour stalled
                      quotes, and overdue repeat bookings.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                    {sampleOpportunities.slice(0, 4).map((opp) => (
                      <div
                        key={opp.id}
                        className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {opp.lead.name} ·{' '}
                            <span className="text-emerald-700">
                              {opp.categoryLabel}
                            </span>
                          </p>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {opp.reason}
                          </p>
                          <p className="text-xs text-slate-400">
                            {opp.lead.service} · Preferred language:{' '}
                            {opp.lead.preferredLanguage} · Sample demo record
                          </p>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                          <span className="font-mono tabular-nums text-sm font-semibold text-emerald-700">
                            {formatCurrency(
                              opp.recoverableRevenue,
                              sampleSettings
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectSampleLeadForDraft(opp.lead.id)
                            }
                            className="min-h-[38px] px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <MessageSquareText className="w-3.5 h-3.5" />
                            <span>Prepare Message</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 3: PREPARE A FOLLOW-UP MESSAGE */}
              {previewStep === 3 && selectedSampleLead && (
                <div className="p-5 sm:p-7 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#0B192C]">
                        Step 3: Prepare &amp; Edit a Follow-Up Message
                      </h3>
                      <p className="mt-0.5 text-sm text-slate-600">
                        Choose a sample lead, language, and channel. Edit the text
                        freely and copy when ready—messages never send
                        automatically.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
                    {/* Controls */}
                    <div className="lg:col-span-5 space-y-4">
                      <div>
                        <label
                          htmlFor="preview-lead-select"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Sample Customer
                        </label>
                        <select
                          id="preview-lead-select"
                          value={selectedSampleLead.id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const found = sampleLeads.find(
                              (l) => l.id === nextId
                            );
                            setSelectedSampleLeadId(nextId);
                            setCustomDraftText(null);
                            if (found?.preferredLanguage === 'Spanish') {
                              setPreviewLanguage('Spanish');
                            } else if (found?.preferredLanguage === 'French') {
                              setPreviewLanguage('French');
                            } else {
                              setPreviewLanguage('English');
                            }
                          }}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {sampleLeads.slice(0, 5).map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} — {l.stage} (
                              {formatCurrency(l.estimatedValue, sampleSettings)})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Draft Language (10 supported in full app)
                        </span>
                        <div
                          role="group"
                          aria-label="Preview message language"
                          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                        >
                          {(
                            ['English', 'Spanish', 'French'] as PreviewLanguage[]
                          ).map((lang) => (
                            <button
                              key={lang}
                              type="button"
                              onClick={() => {
                                setPreviewLanguage(lang);
                                setCustomDraftText(null);
                              }}
                              className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                                previewLanguage === lang
                                  ? 'bg-white text-[#0B192C] shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{lang}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Delivery Format
                        </span>
                        <div
                          role="group"
                          aria-label="Preview delivery format"
                          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
                        >
                          {(
                            [
                              'WhatsApp / SMS',
                              'Email',
                              'Call Script',
                            ] as PreviewChannel[]
                          ).map((ch) => (
                            <button
                              key={ch}
                              type="button"
                              onClick={() => {
                                setPreviewChannel(ch);
                                setCustomDraftText(null);
                              }}
                              className={`min-h-[36px] px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                                previewChannel === ch
                                  ? 'bg-white text-[#0B192C] shadow-2xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {ch}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Editable Sample Output */}
                    <div className="lg:col-span-7 space-y-3">
                      {previewChannel === 'Email' && (
                        <div className="text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">
                            Subject:{' '}
                          </span>
                          <span>{generatedSampleDraft.subject}</span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="sample-draft-editor"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Sample Draft (Editable before copying)
                        </label>
                        <textarea
                          id="sample-draft-editor"
                          rows={4}
                          value={displayedSampleMessage}
                          onChange={(e) => setCustomDraftText(e.target.value)}
                          className="w-full p-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>

                      {generatedSampleDraft.englishTranslation && (
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                          <strong className="font-semibold text-slate-800">
                            English Verification Translation:{' '}
                          </strong>
                          {generatedSampleDraft.englishTranslation}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-500">
                          In signed-in workspaces, live drafts generate on demand
                          via server-side AI.
                        </span>
                        <button
                          type="button"
                          onClick={handleCopySampleDraft}
                          className="min-h-[38px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          {copiedSample ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied Sample</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Sample Draft</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 4: REVIEW AI RECOMMENDATION */}
              {previewStep === 4 && (
                <div className="p-5 sm:p-7 space-y-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#0B192C]">
                      Step 4: Review Operational Recommendations
                    </h3>
                    <p className="mt-0.5 text-sm text-slate-600">
                      Daily Business Insights and the AI Business Advisor summarize
                      open pipeline priorities and practical follow-up routines
                      based on your logged leads.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <p className="text-xs font-semibold text-emerald-800">
                      Sample Daily Focus ({sampleSettings.businessName})
                    </p>
                    <p className="text-sm font-medium text-slate-900 leading-relaxed">
                      Prioritize undecided quotes over 48 hours old (
                      {sampleMetrics.stalledQuotesCount} open estimates) and check
                      in with {sampleMetrics.recurringGapsCount} repeat{' '}
                      {sampleMetrics.recurringGapsCount === 1
                        ? 'client'
                        : 'clients'}{' '}
                      past their target service interval.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-1">
                    <div className="space-y-1.5">
                      <p className="font-mono text-xs text-emerald-700 font-semibold">
                        01. Speed-to-Lead
                      </p>
                      <h4 className="font-display text-sm font-bold text-[#0B192C]">
                        Offer Two Concrete Time Windows
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Reply to new inquiries with two specific appointment
                        options rather than an open-ended question to make
                        confirming easier.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-mono text-xs text-emerald-700 font-semibold">
                        02. Quote Follow-Up
                      </p>
                      <h4 className="font-display text-sm font-bold text-[#0B192C]">
                        Check In on 48-Hour Open Estimates
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Review sent quotes twice a week and ask if the customer
                        wants to adjust the service scope or hold a slot.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-mono text-xs text-emerald-700 font-semibold">
                        03. Repeat Cycles
                      </p>
                      <h4 className="font-display text-sm font-bold text-[#0B192C]">
                        Log Recurring Intervals on Won Jobs
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Record 14, 30, or 90-day intervals on completed jobs so
                        past clients surface when their next visit is due.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Walkthrough Step Navigation & Full Demo Handoff Bar */}
              <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={previewStep === 1}
                    onClick={() =>
                      setPreviewStep((prev) =>
                        prev > 1 ? ((prev - 1) as PreviewStep) : 1
                      )
                    }
                    className="min-h-[38px] px-3.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Previous Step
                  </button>
                  <button
                    type="button"
                    disabled={previewStep === 4}
                    onClick={() =>
                      setPreviewStep((prev) =>
                        prev < 4 ? ((prev + 1) as PreviewStep) : 4
                      )
                    }
                    className="min-h-[38px] px-3.5 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Next Step
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onEnterFullDemo}
                    className="min-h-[38px] px-4 py-2 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Open Full Demo Workspace</span>
                  </button>

                  <button
                    type="button"
                    onClick={onGetStarted}
                    className="min-h-[38px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <span>Get Started</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: THREE CLEAR BENEFITS */}
        <section
          id="benefits"
          className="bg-white border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                Core Value
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                Three Practical Ways RevenuePilot AI Supports Daily Sales
              </h2>
            </div>

            <div className="mt-8 bg-slate-50/60 border border-slate-200 rounded-2xl grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="p-6 sm:p-8 space-y-3">
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                  01.
                </span>
                <h3 className="font-display text-lg font-bold text-[#0B192C]">
                  Organize Your Leads
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Keep track of potential customers, requested services, quoted
                  amounts, contact dates, preferred languages, and notes in one
                  searchable workspace instead of scattered texts and sticky
                  notes.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-3">
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                  02.
                </span>
                <h3 className="font-display text-lg font-bold text-[#0B192C]">
                  Follow Up Smarter
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Prepare relevant WhatsApp, SMS, email, or phone call messages
                  tailored to each lead’s service and quote in up to 10
                  languages, ready for you to review, edit, and copy when
                  sending.
                </p>
              </div>

              <div className="p-6 sm:p-8 space-y-3">
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                  03.
                </span>
                <h3 className="font-display text-lg font-bold text-[#0B192C]">
                  Find Your Next Action
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Understand which sales opportunities may deserve attention—from
                  new inquiries and 48-hour open quotes to past customers overdue
                  for a repeat booking—paired with on-demand AI briefings.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: SHOW THE PRODUCT IN ACTION */}
        <section
          id="product-in-action"
          className="scroll-mt-16 bg-slate-50 border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                Inside the Workspace
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                What You Can Do in Each Section of RevenuePilot AI
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                Explore all six modules included in the application, with a clear
                breakdown of what is calculated automatically and what stays in
                your manual workflow.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Module Selector */}
              <div
                role="tablist"
                aria-label="Workspace Modules"
                className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-2 space-y-1"
              >
                {WORKSPACE_MODULES.map((mod) => {
                  const Icon = mod.icon;
                  const isActive = mod.key === activeModule;
                  return (
                    <button
                      key={mod.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveModule(mod.key)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#0B192C] text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B192C]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{mod.label}</span>
                      </span>
                      <span
                        className={`font-mono tabular-nums text-xs shrink-0 ${
                          isActive ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {mod.number}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Right Module Detail Panel */}
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="pb-5 border-b border-slate-100">
                  <p className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                    {currentModule.number} {currentModule.label}
                  </p>
                  <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#0B192C]">
                    {currentModule.title}
                  </h3>
                  <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                    {currentModule.summary}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-3">
                    Included Capabilities
                  </h4>
                  <ul className="space-y-2.5 text-sm text-slate-700">
                    {currentModule.capabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
                    <strong className="font-semibold text-slate-700">
                      How it operates:{' '}
                    </strong>
                    {currentModule.workflowNote}
                  </p>

                  <button
                    type="button"
                    onClick={onEnterFullDemo}
                    className="min-h-[38px] px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    Try in Demo Workspace
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: WHO IS IT FOR? */}
        <section
          id="who-is-it-for"
          className="scroll-mt-16 bg-white border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                Who It Is Designed For
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                Built for Small Businesses That Quote, Schedule, and Follow Up
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                Designed for owner-operators and small service teams in the USA
                and international markets that want a straightforward way to
                organize inquiries and prepare consistent customer follow-ups.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {AUDIENCE_SEGMENTS.map((seg) => (
                <div
                  key={seg.number}
                  className={`${seg.spanClass} bg-slate-50/70 border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-2">
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                      {seg.number}
                    </span>
                    <h3 className="font-display text-lg font-bold text-[#0B192C]">
                      {seg.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {seg.description}
                    </p>
                  </div>
                  <p className="pt-3 border-t border-slate-200/80 text-xs text-slate-500">
                    Examples: {seg.examples}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 6: PRICING */}
        <section
          id="pricing"
          className="scroll-mt-16 bg-slate-50 border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                  Subscription Plans
                </p>
                <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                  Clear Pricing With Full Workspace Access
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Choose monthly or annual billing. Both plans include the same
                  complete set of RevenuePilot AI features.
                </p>
              </div>

              <a
                href="/pricing"
                onClick={(e) => handleRouteLink(e, '/pricing')}
                className="text-xs sm:text-sm font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Open Dedicated Pricing Page
              </a>
            </div>

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-stretch">
              {/* Monthly Plan: $19/month */}
              <article className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-slate-100">
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#0B192C]">
                        Monthly
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm text-slate-500">
                        Month-to-month subscription billing
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                      Billed monthly
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-tight text-[#0B192C]">
                      $19
                    </span>
                    <span className="text-sm font-medium text-slate-500">
                      /month (USD)
                    </span>
                  </div>

                  <ul className="mt-7 space-y-3 text-sm text-slate-700">
                    {VERIFIED_PLAN_FEATURES.map((feat) => (
                      <li key={feat} className="flex items-start gap-3">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">{feat}</span>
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
                        : 'Subscribe Monthly — $19/month'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </article>

              {/* Annual Plan: $190/year */}
              <article className="bg-[#0B192C] text-white border border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-4 pb-5 border-b border-white/12">
                    <div>
                      <h3 className="font-display text-xl font-bold text-white tracking-wide">
                        Annual
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm text-slate-300">
                        Annual subscription billing
                      </p>
                    </div>
                    <span className="text-xs font-medium text-emerald-300 whitespace-nowrap shrink-0">
                      Billed annually
                    </span>
                  </div>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="font-mono tabular-nums text-4xl sm:text-5xl font-bold tracking-tight text-white">
                      $190
                    </span>
                    <span className="text-sm font-medium text-slate-300">
                      /year (USD)
                    </span>
                  </div>

                  <ul className="mt-7 space-y-3 text-sm text-slate-200">
                    {VERIFIED_PLAN_FEATURES.map((feat) => (
                      <li key={feat} className="flex items-start gap-3">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{feat}</span>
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
                        : 'Subscribe Annually — $190/year'}
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </article>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 px-1">
              <div className="flex items-start sm:items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Subscription checkout and tax invoicing processed by Polar.
                  Prices shown in USD before applicable local tax. Review{' '}
                  <a
                    href="/terms"
                    onClick={(e) => handleRouteLink(e, '/terms')}
                    className="font-medium text-slate-700 hover:text-[#0B192C] underline underline-offset-4"
                  >
                    Terms
                  </a>
                  ,{' '}
                  <a
                    href="/privacy"
                    onClick={(e) => handleRouteLink(e, '/privacy')}
                    className="font-medium text-slate-700 hover:text-[#0B192C] underline underline-offset-4"
                  >
                    Privacy
                  </a>
                  , and{' '}
                  <a
                    href="/refund"
                    onClick={(e) => handleRouteLink(e, '/refund')}
                    className="font-medium text-slate-700 hover:text-[#0B192C] underline underline-offset-4"
                  >
                    Refund Policy
                  </a>
                  .
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 7: TRUST AND FAQ */}
        <section
          id="faq"
          className="scroll-mt-16 bg-white border-b border-slate-200 py-14 sm:py-20"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs sm:text-sm font-semibold text-emerald-700">
                Trust &amp; Frequently Asked Questions
              </p>
              <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
                Clear Answers Before You Create an Account
              </h2>
            </div>

            <div className="mt-8 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200">
              {FAQ_ENTRIES.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                      }
                      className="w-full p-5 sm:p-6 text-left flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 first:rounded-t-2xl last:rounded-b-2xl"
                    >
                      <span className="font-display text-base font-semibold text-[#0B192C]">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#0B192C]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 sm:px-6 pb-6 -mt-1 text-sm text-slate-600 leading-relaxed max-w-3xl space-y-2.5">
                        <p>{item.answer}</p>
                        {'actionPath' in item && item.actionPath && (
                          <p>
                            <a
                              href={item.actionPath}
                              onClick={(e) =>
                                handleRouteLink(e, item.actionPath as string)
                              }
                              className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
                            >
                              <span>{item.actionLabel}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                            </a>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Closing Conversion Block */}
            <div className="mt-12 bg-[#0B192C] text-white rounded-2xl p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <h2 className="font-display text-2xl font-bold tracking-tight text-white text-balance">
                  Start Organizing Leads and Follow-Ups Today
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Create your private workspace with Google or Email sign-up, or
                  test the interactive sample preview first.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handleExploreDemoClick(undefined, 1)}
                  className="min-h-[44px] px-5 py-2.5 border border-white/20 hover:bg-white/10 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Explore the Demo
                </button>
                <a
                  href="/contact-us"
                  onClick={(e) => handleRouteLink(e, '/contact-us')}
                  className="min-h-[44px] px-4 py-2.5 text-slate-200 hover:text-white text-sm font-medium underline underline-offset-4 inline-flex items-center whitespace-nowrap shrink-0"
                >
                  Contact Us
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Public Website Footer */}
      <footer className="bg-white py-8">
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
              Monthly $19/month · Annual $190/year
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href="#product-preview"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('product-preview');
              }}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Demo Preview
            </a>
            <a
              href="/pricing"
              onClick={(e) => handleRouteLink(e, '/pricing')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Pricing
            </a>
            <a
              href="/contact-us"
              onClick={(e) => handleRouteLink(e, '/contact-us')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Contact Us
            </a>
            <a
              href="/terms"
              onClick={(e) => handleRouteLink(e, '/terms')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Terms of Service
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleRouteLink(e, '/privacy')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Privacy Policy
            </a>
            <a
              href="/refund"
              onClick={(e) => handleRouteLink(e, '/refund')}
              className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
            >
              Refund Policy
            </a>
            {isAuthenticated ? (
              <a
                href="/"
                onClick={(e) => handleRouteLink(e, '/')}
                className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
              >
                Open Workspace
              </a>
            ) : (
              <a
                href="/login"
                onClick={(e) => {
                  e.preventDefault();
                  onSignIn();
                }}
                className="hover:text-slate-900 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
              >
                Sign In
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
