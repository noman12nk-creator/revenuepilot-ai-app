import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  MessageSquareText,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { DEFAULT_PLACEHOLDER_BUSINESS_NAME } from '../data/samplePresets';
import {
  BusinessSettings,
  DailyBriefingData,
  DashboardMetrics,
  Lead,
  LeadStage,
  NavTab,
  OpportunityItem,
} from '../types';
import {
  buildRevenueSeries,
  formatCurrency,
  formatRelativeDays,
} from '../utils/analytics';

interface DashboardViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  opportunities: OpportunityItem[];
  metrics: DashboardMetrics;
  briefing: DailyBriefingData | null;
  briefingUpdatedAt?: string | null;
  briefingLoading: boolean;
  briefingError: string | null;
  onRefreshBriefing: () => void;
  onNavigate: (tab: NavTab) => void;
  onFilterLeadsByStage: (stage: LeadStage | 'All') => void;
  onDraftFollowUp: (lead: Lead, suggestedGoal?: string) => void;
  onAddLead: () => void;
  isDemoMode?: boolean;
  onEnterDemoMode?: () => void;
}

const STAGE_ORDER: LeadStage[] = [
  LeadStage.New,
  LeadStage.Contacted,
  LeadStage.Quoted,
  LeadStage.Won,
  LeadStage.Lost,
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  leads,
  opportunities,
  metrics,
  briefing,
  briefingUpdatedAt,
  briefingLoading,
  briefingError,
  onRefreshBriefing,
  onNavigate,
  onFilterLeadsByStage,
  onDraftFollowUp,
  onAddLead,
  isDemoMode = false,
  onEnterDemoMode,
}) => {
  const [chartRange, setChartRange] = useState<'6m' | '3m' | '30d'>('6m');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const isEmptyWorkspace = leads.length === 0;
  const needsBusinessSetup =
    !isDemoMode && settings.businessName === DEFAULT_PLACEHOLDER_BUSINESS_NAME;

  const sampleCount = useMemo(
    () => leads.filter((l) => l.isSample).length,
    [leads]
  );

  const actualRecoveredRevenue = useMemo(
    () => leads.reduce((sum, lead) => sum + (lead.recoveryOutcome === 'recovered' ? (lead.recoveredRevenue ?? 0) : 0), 0),
    [leads]
  );

  const chartSeries = useMemo(
    () => buildRevenueSeries(leads, metrics, chartRange),
    [leads, metrics, chartRange]
  );

  const activePoint =
    hoveredIdx !== null && chartSeries[hoveredIdx]
      ? chartSeries[hoveredIdx]
      : chartSeries[chartSeries.length - 1];

  const maxChartVal = useMemo(() => {
    const highest = Math.max(
      ...chartSeries.flatMap((p) => [p.wonRevenue, p.recoverablePipeline]),
      1000
    );
    return Math.ceil(highest * 1.15);
  }, [chartSeries]);

  const stageSummary = useMemo(() => {
    return STAGE_ORDER.map((stage) => {
      const stageLeads = leads.filter((l) => l.stage === stage);
      const value = stageLeads.reduce((sum, l) => sum + l.estimatedValue, 0);
      const share =
        leads.length > 0 ? Math.round((stageLeads.length / leads.length) * 100) : 0;
      return {
        stage,
        count: stageLeads.length,
        value,
        share,
      };
    });
  }, [leads]);

  // Immediate deterministic fallback briefing when live AI briefing hasn't been fetched yet
  const defaultBriefing: DailyBriefingData = useMemo(() => {
    if (isEmptyWorkspace) {
      return {
        headline:
          'Your workspace is clean and ready — add your first customer lead to begin tracking follow-ups and revenue.',
        priorityAction: needsBusinessSetup
          ? 'Enter your business name in Settings, then log your first customer inquiry or quote.'
          : 'Click Add Lead to log your first incoming inquiry, open quote, or past repeat customer.',
        insights: [
          {
            title: '1. Configure Your Business Identity',
            detail:
              'Set your business name, sender name, currency, and default AI message language in Settings.',
            impactLabel: settings.currencyCode,
          },
          {
            title: '2. Log Active Inquiries & Open Quotes',
            detail:
              'Add leads as New or Quoted so RevenuePilot AI automatically flags 48-hour stalled estimates.',
            impactLabel: `${formatCurrency(0, settings)} open`,
          },
          {
            title: '3. Track Repeat Customer Intervals',
            detail:
              'Set a recurring interval (such as 14, 30, or 60 days) on Won customers to catch overdue repeat bookings.',
            impactLabel: '0 leads',
          },
        ],
      };
    }

    const topOpp = opportunities[0];
    const stalledValue = opportunities
      .filter((o) => o.category === 'stalled_quote')
      .reduce((s, o) => s + o.recoverableRevenue, 0);
    const recurringValue = opportunities
      .filter((o) => o.category === 'recurring_gap')
      .reduce((s, o) => s + o.recoverableRevenue, 0);

    return {
      headline:
        opportunities.length > 0
          ? `${formatCurrency(metrics.potentialRevenue, settings)} in open quotes and repeat service bookings is ready for recovery today.`
          : `All active inquiries for ${settings.businessName} are up to date.`,
      priorityAction: topOpp
        ? `Prioritize ${topOpp.lead.name} (${topOpp.lead.service}, ${formatCurrency(
            topOpp.recoverableRevenue,
            settings
          )}) — ${topOpp.categoryLabel.toLowerCase()}.`
        : 'Add new customer inquiries as they arrive to track follow-up timing automatically.',
      insights: [
        {
          title: 'Undecided Quotes Ready to Close',
          detail:
            metrics.stalledQuotesCount > 0
              ? `${metrics.stalledQuotesCount} quoted ${
                  metrics.stalledQuotesCount === 1 ? 'customer has' : 'customers have'
                } waited 2+ days. Sending a low-pressure slot check typically converts 1 in 3.`
              : 'No quoted estimates are stalling past 48 hours right now.',
          impactLabel: formatCurrency(stalledValue, settings),
        },
        {
          title: 'Overdue Repeat Customer Cycles',
          detail:
            metrics.recurringGapsCount > 0
              ? `${metrics.recurringGapsCount} past won ${
                  metrics.recurringGapsCount === 1 ? 'client is' : 'clients are'
                } overdue on their recurring ${settings.industry.toLowerCase()} schedule.`
              : 'Recurring clients are currently within their regular booking intervals.',
          impactLabel: formatCurrency(recurringValue, settings),
        },
        {
          title: 'Average Ticket & Win Rate Health',
          detail: `Current pipeline averages ${formatCurrency(
            metrics.averageDealSize,
            settings
          )} per booking with a ${metrics.conversionRate}% closed-won conversion rate.`,
          impactLabel: `${metrics.conversionRate}% won`,
        },
      ],
    };
  }, [isEmptyWorkspace, needsBusinessSetup, opportunities, metrics, settings]);

  const displayedBriefing = briefing || defaultBriefing;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Page Title & Sample Data Notice */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
            Business Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {needsBusinessSetup ? (
              <>
                Currency: {settings.currencyCode} ({settings.currencySymbol}) · Language:{' '}
                {settings.language} ·{' '}
                <button
                  type="button"
                  onClick={() => onNavigate(NavTab.Settings)}
                  className="font-medium text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline"
                >
                  Set your business details
                </button>
              </>
            ) : (
              <>
                {settings.businessName} · {settings.industry} · {settings.country} (
                {settings.currencyCode})
              </>
            )}
          </p>
        </div>

        {isDemoMode && sampleCount > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
            <span>
              Demo dataset active ({sampleCount} sample{' '}
              {sampleCount === 1 ? 'record' : 'records'})
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <button
              type="button"
              onClick={() => onNavigate(NavTab.Settings)}
              className="font-medium text-emerald-700 hover:text-emerald-800 underline-offset-4 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Switch Demo Industry</span>
            </button>
          </div>
        )}
      </div>

      {/* Helpful Empty Workspace Onboarding Card for New Accounts */}
      {isEmptyWorkspace && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B192C]">
              Welcome to your clean workspace
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your account starts with zero sample leads or demo figures. Enter your
              business profile and add your first customer inquiry to track open
              quotes, overdue repeat services, and multilingual AI follow-ups.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onAddLead}
              className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Lead</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate(NavTab.Settings)}
              className="min-h-[42px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Building2 className="w-4 h-4 text-slate-500" />
              <span>Business Settings</span>
            </button>

            {!isDemoMode && onEnterDemoMode && (
              <button
                type="button"
                onClick={onEnterDemoMode}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline whitespace-nowrap"
              >
                Preview Demo Mode
              </button>
            )}
          </div>
        </section>
      )}

      {/* 4-Column Primary KPI Strip (Single-Elevation, Tabular Numerals) */}
      <section
        aria-label="Key Business Metrics"
        className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <button
          type="button"
          onClick={() => {
            onFilterLeadsByStage('All');
            onNavigate(NavTab.Leads);
          }}
          className="p-5 sm:p-6 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 rounded-t-xl sm:rounded-tr-none sm:rounded-l-xl"
        >
          <p className="text-xs font-medium text-slate-500">Total Leads</p>
          <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0B192C]">
            {metrics.totalLeads}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Avg value {formatCurrency(metrics.averageDealSize, settings)} · View all
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavTab.Opportunities)}
          className="p-5 sm:p-6 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
        >
          <p className="text-xs font-medium text-slate-500">Pending Follow-Ups</p>
          <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-amber-700">
            {metrics.pendingFollowUps}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {metrics.stalledQuotesCount} quotes · {metrics.recurringGapsCount} repeat gaps
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavTab.Opportunities)}
          className="p-5 sm:p-6 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 border-t lg:border-t-0 border-slate-200"
        >
          <p className="text-xs font-medium text-slate-500">Potential Revenue</p>
          <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-emerald-700">
            {formatCurrency(metrics.potentialRevenue, settings)}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Open quotes + overdue repeat bookings
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(NavTab.Opportunities)}
          className="p-5 sm:p-6 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
        >
          <p className="text-xs font-medium text-slate-500">Actual Recovered Revenue</p>
          <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-emerald-700">
            {formatCurrency(actualRecoveredRevenue, settings)}
          </p>
          <p className="mt-2 text-xs text-slate-500">Verified recovery outcomes · View details</p>
        </button>

        <button
          type="button"
          onClick={() => {
            onFilterLeadsByStage(LeadStage.Won);
            onNavigate(NavTab.Leads);
          }}
          className="p-5 sm:p-6 text-left hover:bg-slate-50/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 border-t lg:border-t-0 border-slate-200 rounded-b-xl sm:rounded-bl-none sm:rounded-r-xl"
        >
          <p className="text-xs font-medium text-slate-500">Won Customers</p>
          <p className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0B192C]">
            {metrics.wonCustomers}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {formatCurrency(metrics.wonRevenue, settings)} booked · {metrics.conversionRate}% win rate
          </p>
        </button>
      </section>

      {/* Interactive Revenue Chart + Pipeline Stage Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Interactive Revenue & Recoverable Pipeline Chart */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
                  Booked Revenue vs. Recoverable Pipeline
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hover or tap bars to inspect period revenue and open follow-up value
                </p>
              </div>

              {/* Interactive Segmented Timeframe Filter */}
              <div
                role="group"
                aria-label="Chart Timeframe"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
              >
                {(
                  [
                    { id: '6m', label: '6 Months' },
                    { id: '3m', label: 'Quarter' },
                    { id: '30d', label: '30 Days' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setChartRange(opt.id);
                      setHoveredIdx(null);
                    }}
                    className={`min-h-[32px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      chartRange === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {isEmptyWorkspace ? (
              <div className="py-16 px-4 text-center">
                <p className="text-sm font-semibold text-slate-900">
                  No revenue or pipeline activity recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  As you log customer inquiries and mark jobs Won, real booked
                  revenue and open pipeline figures will appear here by period.
                </p>
                <button
                  type="button"
                  onClick={onAddLead}
                  className="mt-4 min-h-[38px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Customer Lead</span>
                </button>
              </div>
            ) : (
              <>
                {/* Active Period Readout */}
                {activePoint && (
                  <div className="py-4 flex flex-wrap items-center justify-between gap-4 text-xs border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      <span className="font-semibold text-slate-900">
                        Period: {activePoint.label}
                      </span>
                      <span className="inline-flex items-center gap-2 text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#0B192C] inline-block" />
                        <span>Booked Won:</span>
                        <strong className="font-mono tabular-nums text-slate-900">
                          {formatCurrency(activePoint.wonRevenue, settings)}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-2 text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                        <span>Open &amp; Recoverable:</span>
                        <strong className="font-mono tabular-nums text-emerald-700">
                          {formatCurrency(
                            activePoint.recoverablePipeline,
                            settings
                          )}
                        </strong>
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-500">
                      {activePoint.inquiries} customer{' '}
                      {activePoint.inquiries === 1 ? 'inquiry' : 'inquiries'}
                    </span>
                  </div>
                )}

                {/* Responsive Interactive SVG Grouped Bar Chart */}
                <div className="mt-5 pt-2">
                  <div className="h-56 sm:h-64 w-full">
                    <svg
                      viewBox="0 0 640 220"
                      className="w-full h-full overflow-visible"
                      role="img"
                      aria-label="Booked revenue and recoverable pipeline bar chart"
                    >
                      {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                        const y = 185 - ratio * 155;
                        const tickVal = Math.round(maxChartVal * ratio);
                        return (
                          <g key={idx}>
                            <line
                              x1={56}
                              x2={628}
                              y1={y}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeDasharray={ratio === 0 ? undefined : '3 3'}
                              strokeWidth={1}
                            />
                            <text
                              x={48}
                              y={y + 4}
                              textAnchor="end"
                              className="fill-slate-400 text-[10px] font-mono tabular-nums"
                            >
                              {formatCurrency(tickVal, settings)}
                            </text>
                          </g>
                        );
                      })}

                      {chartSeries.map((pt, idx) => {
                        const slotWidth = 572 / chartSeries.length;
                        const centerX = 56 + slotWidth * idx + slotWidth / 2;
                        const barW = Math.min(26, slotWidth * 0.28);
                        const wonH =
                          pt.wonRevenue > 0
                            ? Math.max(4, (pt.wonRevenue / maxChartVal) * 155)
                            : 0;
                        const pipeH =
                          pt.recoverablePipeline > 0
                            ? Math.max(
                                4,
                                (pt.recoverablePipeline / maxChartVal) * 155
                              )
                            : 0;
                        const isFocused =
                          hoveredIdx === idx ||
                          (hoveredIdx === null && idx === chartSeries.length - 1);

                        return (
                          <g
                            key={pt.label}
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onMouseLeave={() => setHoveredIdx(null)}
                            onClick={() => setHoveredIdx(idx)}
                          >
                            <rect
                              x={56 + slotWidth * idx + 4}
                              y={20}
                              width={slotWidth - 8}
                              height={175}
                              rx={6}
                              fill={isFocused ? '#f1f5f9' : 'transparent'}
                            />
                            {wonH > 0 && (
                              <rect
                                x={centerX - barW - 2}
                                y={185 - wonH}
                                width={barW}
                                height={wonH}
                                rx={3}
                                fill={isFocused ? '#0B192C' : '#334155'}
                              />
                            )}
                            {pipeH > 0 && (
                              <rect
                                x={centerX + 2}
                                y={185 - pipeH}
                                width={barW}
                                height={pipeH}
                                rx={3}
                                fill={isFocused ? '#059669' : '#10b981'}
                              />
                            )}
                            <text
                              x={centerX}
                              y={206}
                              textAnchor="middle"
                              className={`text-[11px] ${
                                isFocused
                                  ? 'fill-slate-900 font-semibold'
                                  : 'fill-slate-500'
                              }`}
                            >
                              {pt.label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Pipeline Stage Breakdown */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="pb-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
                  Pipeline by Stage
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select any stage to filter customer records
                </p>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {stageSummary.map((row) => (
                <button
                  key={row.stage}
                  type="button"
                  onClick={() => {
                    onFilterLeadsByStage(row.stage);
                    onNavigate(NavTab.Leads);
                  }}
                  className="w-full py-3 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      {row.stage}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.count} {row.count === 1 ? 'lead' : 'leads'} ·{' '}
                      <strong className="text-slate-900">
                        {formatCurrency(row.value, settings)}
                      </strong>
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <svg
                      viewBox="0 0 100 6"
                      preserveAspectRatio="none"
                      className="w-full h-full block"
                      aria-hidden="true"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={Math.max(row.share, row.count > 0 ? 6 : 0)}
                        height={6}
                        rx={3}
                        className={
                          row.stage === LeadStage.Won
                            ? 'fill-emerald-600'
                            : row.stage === LeadStage.Quoted
                            ? 'fill-[#0B192C]'
                            : row.stage === LeadStage.Lost
                            ? 'fill-slate-400'
                            : 'fill-slate-700'
                        }
                      />
                    </svg>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500">
              Need to log a phone or walk-in inquiry?
            </span>
            <button
              type="button"
              onClick={onAddLead}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Add Lead</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Daily Business Insights & Priority Follow-Up Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daily AI Business Insights */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
                Daily Business Insights
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Actionable revenue and conversion observations from your live pipeline
              </p>
              {briefing && !briefingLoading && (
                <p className="mt-1.5 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Live AI briefing active
                    {briefingUpdatedAt ? ` · Updated ${briefingUpdatedAt}` : ''}
                  </span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onRefreshBriefing}
              disabled={briefingLoading}
              className="min-h-[38px] px-3.5 py-1.5 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${briefingLoading ? 'animate-spin' : ''}`}
              />
              <span>
                {briefingLoading
                  ? 'Analyzing Pipeline...'
                  : briefing
                  ? 'Refresh Live AI Briefing'
                  : 'Generate Live AI Briefing'}
              </span>
            </button>
          </div>

          {briefingError && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-red-900">
                    Live AI Briefing could not be generated
                  </p>
                  <p className="mt-0.5 text-red-800 leading-relaxed">
                    {briefingError}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onRefreshBriefing}
                disabled={briefingLoading}
                className="min-h-[32px] px-3 py-1 bg-white hover:bg-red-100/60 border border-red-300 text-red-900 font-medium rounded-md transition-colors whitespace-nowrap shrink-0 self-start sm:self-center disabled:opacity-50"
              >
                Try Again
              </button>
            </div>
          )}

          {briefingLoading ? (
            <div className="mt-5 space-y-4 animate-pulse">
              <div className="h-5 bg-slate-100 rounded w-4/5" />
              <div className="h-4 bg-slate-100 rounded w-3/5" />
              <div className="pt-3 space-y-3">
                <div className="h-14 bg-slate-100 rounded-lg" />
                <div className="h-14 bg-slate-100 rounded-lg" />
                <div className="h-14 bg-slate-100 rounded-lg" />
              </div>
            </div>
          ) : (
            <div className="mt-5">
              <p className="text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                {displayedBriefing.headline}
              </p>
              <p className="mt-2 text-xs sm:text-sm text-emerald-800 bg-emerald-50/70 border border-emerald-200/70 rounded-lg px-3.5 py-2.5">
                <strong className="font-semibold">Next 30-Minute Focus:</strong>{' '}
                {displayedBriefing.priorityAction}
              </p>

              <div className="mt-5 divide-y divide-slate-100">
                {(displayedBriefing.insights || []).map((item, idx) => (
                  <div
                    key={idx}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#0B192C] whitespace-nowrap shrink-0 sm:pl-4">
                      {item.impactLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Priority Recovery Queue */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
                  Priority Follow-Ups
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customers needing a reply or repeat booking check-in
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(NavTab.Opportunities)}
                className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
              >
                See all ({opportunities.length})
              </button>
            </div>

            {opportunities.length === 0 ? (
              <div className="py-10 text-center">
                <TrendingUp className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  Zero overdue follow-ups
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                  Every active customer inquiry and repeat cycle is currently on track.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 mt-2">
                {opportunities.slice(0, 4).map((opp) => (
                  <div
                    key={opp.id}
                    className="py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {opp.lead.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {opp.categoryLabel} · {opp.lead.service}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Last contact {formatRelativeDays(opp.lead.lastContactedAt)}
                        {opp.lead.isSample ? ' · Sample data' : ''}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                        {formatCurrency(opp.recoverableRevenue, settings)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDraftFollowUp(opp.lead, opp.suggestedGoal)}
                        className="min-h-[32px] px-2.5 py-1 bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-800 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <MessageSquareText className="w-3.5 h-3.5" />
                        <span>Draft</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
