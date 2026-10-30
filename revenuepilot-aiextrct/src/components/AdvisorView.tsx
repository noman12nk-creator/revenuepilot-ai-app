import React, { useMemo, useState } from 'react';
import { Compass, RefreshCw, Send } from 'lucide-react';
import { fetchBusinessAdvisor } from '../services/aiService';
import {
  AdvisorResponse,
  BusinessSettings,
  DashboardMetrics,
  Lead,
} from '../types';
import { formatCurrency } from '../utils/analytics';

interface AdvisorViewProps {
  settings: BusinessSettings;
  metrics: DashboardMetrics;
  leads: Lead[];
}

const STARTER_QUESTIONS = [
  'How do we close more open quotes within 48 hours?',
  'Build a simple repeat-booking routine for past customers',
  'How can we raise average booking value without losing price shoppers?',
  'Suggest a 15-minute daily follow-up habit for a busy owner',
];

export const AdvisorView: React.FC<AdvisorViewProps> = ({
  settings,
  metrics,
  leads,
}) => {
  const [questionInput, setQuestionInput] = useState('');
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AdvisorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Grounded default operational playbook tailored to the live metrics & industry
  const baselinePlaybook: AdvisorResponse = useMemo(
    () => ({
      advisorSummary:
        metrics.totalLeads === 0
          ? `Your workspace currently has 0 logged customer leads. As you add inquiries and quotes, RevenuePilot AI will benchmark your win rate, stalled estimates, and overdue repeat bookings in ${settings.currencyCode}.`
          : `For ${settings.businessName} (${settings.industry}), your fastest path to higher monthly revenue is tightening quote follow-up timing and turning one-time bookings into predictable repeat schedules. You currently hold ${formatCurrency(
              metrics.potentialRevenue,
              settings
            )} in open quotes and overdue repeat cycles.`,
      recommendations: [
        {
          category: 'Speed-to-Lead',
          title: '5-Minute Two-Option Slot Reply for New Inquiries',
          mechanism:
            'Whenever a new inquiry arrives via WhatsApp, web form, or phone, reply immediately with two specific appointment windows (e.g., "Tuesday at 10 AM or Thursday at 2 PM") instead of an open-ended question.',
          expectedImpact:
            'Lifts new inquiry-to-quote conversion by 25–40% in local service markets.',
        },
        {
          category: 'Quote Conversion',
          title: '48-Hour Helpful Check-In on Open Estimates',
          mechanism:
            metrics.stalledQuotesCount > 0
              ? `Review your ${metrics.stalledQuotesCount} stalled ${
                  metrics.stalledQuotesCount === 1 ? 'quote' : 'quotes'
                } every Tuesday and Thursday morning. Offer a clear scope adjustment or hold a priority slot for 24 hours.`
              : 'Review open quotes every Tuesday and Thursday morning. Offer a clear scope adjustment or hold a priority slot for 24 hours.',
          expectedImpact:
            metrics.potentialRevenue > 0
              ? `Recovers an estimated 25–35% of your ${formatCurrency(
                  metrics.potentialRevenue,
                  settings
                )} open pipeline.`
              : 'Recovers an estimated 25–35% of undecided customer quotes.',
        },
        {
          category: 'Recurring Retention',
          title: 'Pre-Book Next Cycle Before Leaving the Job Site',
          mechanism: `Ask completed ${settings.industry.toLowerCase()} clients if they want their next ${
            settings.industry === 'Salon & Beauty'
              ? '6-week visit'
              : settings.industry === 'Cleaning Services'
              ? '2-week or 4-week clean'
              : 'seasonal maintenance check'
          } penciled in before invoicing—and follow up 5 days after their target repeat date if missed.`,
          expectedImpact:
            'Increases repeat customer lifetime value by 1.8x over 6 months.',
        },
        {
          category: 'Average Ticket Value',
          title: 'Present Standard + Premium Add-On Option on Every Quote',
          mechanism:
            metrics.averageDealSize > 0
              ? `Include one high-margin add-on alongside your standard ${formatCurrency(
                  metrics.averageDealSize,
                  settings
                )} service quote so customers compare value tiers rather than shopping purely on base price.`
              : 'Include one high-margin add-on alongside your standard service quote so customers compare value tiers rather than shopping purely on base price.',
          expectedImpact:
            'Raises average booking ticket by 15–22% with zero extra ad spend.',
        },
      ],
    }),
    [settings, metrics]
  );

  const displayed = aiResponse || baselinePlaybook;

  const runAdvisor = async (customQuestion?: string) => {
    setLoading(true);
    setError(null);
    const trimmed = customQuestion?.trim() || '';
    setActiveQuestion(trimmed || null);

    try {
      const res = await fetchBusinessAdvisor({
        business: settings,
        metrics,
        leads,
        question: trimmed || undefined,
      });
      setAiResponse(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch AI Advisor insights right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionInput.trim()) return;
    runAdvisor(questionInput);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
            AI Business Advisor
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Conversion strategies and daily operational playbooks calibrated to {settings.businessName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => runAdvisor()}
          disabled={loading}
          className="min-h-[42px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Analyzing Funnel...' : 'Run Tailored AI Audit'}</span>
        </button>
      </div>

      {/* Live Context Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Current Win Rate</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0B192C]">
            {metrics.conversionRate}%
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500">Average Booking</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#0B192C]">
            {formatCurrency(metrics.averageDealSize, settings)}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-t lg:border-t-0 border-slate-200">
          <p className="text-xs text-slate-500">Stalled Quotes</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-amber-700">
            {metrics.stalledQuotesCount}
          </p>
        </div>
        <div className="p-4 sm:p-5 border-t lg:border-t-0 border-slate-200">
          <p className="text-xs text-slate-500">Overdue Repeat Gaps</p>
          <p className="mt-1 font-mono tabular-nums text-xl font-semibold text-emerald-700">
            {metrics.recurringGapsCount}
          </p>
        </div>
      </section>

      {/* Ask Specific Operational Question */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-emerald-600 shrink-0" />
          <h2 className="font-display text-base font-semibold text-[#0B192C]">
            Ask Your Business Advisor
          </h2>
        </div>

        <form
          onSubmit={handleSubmitQuestion}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder={`Ask about pricing, follow-up timing, no-shows, or scaling ${settings.industry.toLowerCase()}...`}
            className="flex-1 h-11 px-4 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={loading || !questionInput.trim()}
            className="min-h-[44px] px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>Ask Advisor</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {STARTER_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestionInput(q);
                runAdvisor(q);
              }}
              disabled={loading}
              className="min-h-[34px] px-3 py-1.5 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Advisor Diagnosis & Playbook Cards */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-5 bg-slate-100 rounded w-3/4" />
            <div className="h-4 bg-slate-100 rounded w-2/3" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
              <div className="h-36 bg-slate-100 rounded-lg" />
              <div className="h-36 bg-slate-100 rounded-lg" />
              <div className="h-36 bg-slate-100 rounded-lg" />
              <div className="h-36 bg-slate-100 rounded-lg" />
            </div>
          </div>
        ) : (
          <>
            <div className="pb-5 border-b border-slate-100">
              {activeQuestion && (
                <p className="text-xs font-medium text-emerald-700 mb-1">
                  Advisor Response · &ldquo;{activeQuestion}&rdquo;
                </p>
              )}
              <h2 className="font-display text-lg font-semibold text-[#0B192C]">
                Executive Diagnosis
              </h2>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed max-w-4xl">
                {displayed.advisorSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
              {displayed.recommendations.map((rec, index) => (
                <div
                  key={index}
                  className="pb-6 border-b border-slate-100 last:border-b-0 md:nth-last-2:border-b-0 space-y-2"
                >
                  <p className="text-xs text-slate-500">
                    0{index + 1}. {rec.category}
                  </p>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {rec.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {rec.mechanism}
                  </p>
                  <p className="pt-1 text-xs font-medium text-emerald-800">
                    Expected Outcome: {rec.expectedImpact}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
