import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  MessageSquareText,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  BusinessSettings,
  Lead,
  OpportunityCategory,
  OpportunityItem,
} from '../types';
import { formatCurrency } from '../utils/analytics';

interface OpportunitiesViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  opportunities: OpportunityItem[];
  onRecordRecoveryOutcome: (leadId: string, outcome: 'recovered' | 'not_recovered', amount?: number) => void;
  aiStrategySummary: string | null;
  aiScanLoading: boolean;
  aiScanError: string | null;
  onRunAiScan: () => void;
  onDraftFollowUp: (lead: Lead, suggestedGoal?: string) => void;
  onMarkContacted: (leadId: string) => void;
}

type FilterKey = 'all' | OpportunityCategory;

export const OpportunitiesView: React.FC<OpportunitiesViewProps> = ({
  settings,
  leads,
  opportunities,
  onRecordRecoveryOutcome,
  aiStrategySummary,
  aiScanLoading,
  aiScanError,
  onRunAiScan,
  onDraftFollowUp,
  onMarkContacted,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [markedIds, setMarkedIds] = useState<Record<string, boolean>>({});
  const recoveredRevenue = useMemo(() => leads.reduce((sum, lead) => sum + (lead.recoveryOutcome === 'recovered' ? (lead.recoveredRevenue ?? 0) : 0), 0), [leads]);

  const filtered = useMemo(() => {
    if (filter === 'all') return opportunities;
    return opportunities.filter((item) => item.category === filter);
  }, [opportunities, filter]);

  const totalRecoverable = useMemo(
    () => opportunities.reduce((sum, item) => sum + item.recoverableRevenue, 0),
    [opportunities]
  );

  const stalledQuotesSum = useMemo(
    () =>
      opportunities
        .filter((o) => o.category === 'stalled_quote')
        .reduce((sum, o) => sum + o.recoverableRevenue, 0),
    [opportunities]
  );

  const recurringGapsSum = useMemo(
    () =>
      opportunities
        .filter((o) => o.category === 'recurring_gap')
        .reduce((sum, o) => sum + o.recoverableRevenue, 0),
    [opportunities]
  );

  const handleMarkContacted = (leadId: string) => {
    setMarkedIds((prev) => ({ ...prev, [leadId]: true }));
    setTimeout(() => {
      onMarkContacted(leadId);
    }, 220);
  };

  const renderUrgencyIcon = (urgency: OpportunityItem['urgency']) => {
    if (urgency === 'High') {
      return <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />;
    }
    if (urgency === 'Medium') {
      return <Clock className="w-4 h-4 text-slate-600 shrink-0" />;
    }
    return <RotateCcw className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
            AI Revenue Opportunities
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Automatically surfaces unanswered leads, stalled quotes, and overdue recurring service cycles
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAiScan}
          disabled={aiScanLoading || opportunities.length === 0}
          className="min-h-[42px] px-4 py-2 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            {aiScanLoading
              ? 'Generating Recovery Hooks...'
              : 'Generate AI Recovery Hooks'}
          </span>
        </button>
      </div>

      {/* Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Actual Recovered Revenue</p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-emerald-700">{formatCurrency(recoveredRevenue, settings)}</p>
          <p className="mt-1 text-xs text-slate-500">Recorded from recovered customers</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            Total Recoverable Revenue
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-emerald-700">
            {formatCurrency(totalRecoverable, settings)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {opportunities.length} detected customer{' '}
            {opportunities.length === 1 ? 'opportunity' : 'opportunities'}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            Stalled Quotes (48h+ Idle)
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0B192C]">
            {formatCurrency(stalledQuotesSum, settings)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ready for warm check-in message
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">
            Overdue Repeat Service Gaps
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#0B192C]">
            {formatCurrency(recurringGapsSum, settings)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Past won clients due for next visit
          </p>
        </div>
      </section>

      {/* AI Strategy Summary Banner when generated */}
      {aiScanError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
          {aiScanError}
        </div>
      )}

      {aiStrategySummary && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-semibold text-emerald-900">
            AI Outreach Sequencing Plan
          </p>
          <p className="mt-1 text-sm text-slate-800 leading-relaxed">
            {aiStrategySummary}
          </p>
        </div>
      )}

      {/* Interactive Filter Tabs */}
      <div className="flex items-center justify-between gap-4 overflow-x-auto pb-1">
        <div
          role="group"
          aria-label="Filter Opportunities"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
        >
          {(
            [
              { id: 'all', label: 'All Opportunities' },
              { id: 'unanswered_inquiry', label: 'New Inquiries' },
              { id: 'stalled_quote', label: 'Stalled Quotes' },
              { id: 'recurring_gap', label: 'Recurring Gaps' },
              { id: 'cooling_followup', label: 'Pending Check-In' },
              { id: 'winback_candidate', label: 'Win-Back' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Opportunity Rows */}
      <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-semibold text-slate-900">
              No opportunities in this category
            </p>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Switch filter tabs or add customer records with quote dates or recurring service intervals to detect revenue gaps automatically.
            </p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors"
              >
                Show All Opportunities
              </button>
            )}
          </div>
        ) : (
          filtered.map((item) => {
            const isMarked = Boolean(markedIds[item.lead.id]);
            return (
              <div
                key={item.id}
                className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-slate-50/60 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    {renderUrgencyIcon(item.urgency)}
                    <h2 className="font-display text-base font-semibold text-slate-900 truncate">
                      {item.lead.name}
                    </h2>
                  </div>

                  {/* Clean Unboxed Metadata per Zero-Pill Rule */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">
                      {item.categoryLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.urgency} priority</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.lead.service}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.lead.preferredLanguage}</span>
                    {item.lead.isSample && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Sample data</span>
                      </>
                    )}
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">
                    {item.reason}
                  </p>

                  {item.aiHook && (
                    <div className="pt-1.5 text-xs text-emerald-900">
                      <span className="font-semibold">Suggested AI Angle: </span>
                      <span>{item.aiHook}</span>
                      {item.aiTiming && (
                        <span className="text-slate-500">
                          {' '}
                          · Best timing: {item.aiTiming}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Action Zone */}
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <div className="lg:text-right">
                    <p className="text-xs text-slate-500">Est. Value</p>
                    <p className="font-mono tabular-nums text-lg font-semibold text-emerald-700">
                      {formatCurrency(item.recoverableRevenue, settings)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => {
                      const raw = window.prompt('Enter the actual revenue recovered:', String(item.lead.estimatedValue));
                      if (raw === null) return;
                      if (!raw.trim()) { window.alert('Enter the actual recovered amount.'); return; }
                      const amount = Number(raw);
                      if (!Number.isFinite(amount) || amount < 0) { window.alert('Enter a valid amount of 0 or more.'); return; }
                      onRecordRecoveryOutcome(item.lead.id, 'recovered', amount);
                    }} className="min-h-[40px] px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg whitespace-nowrap">Mark Recovered</button>
                    <button type="button" onClick={() => { if (window.confirm('Mark this opportunity as not recovered?')) onRecordRecoveryOutcome(item.lead.id, 'not_recovered', 0); }} className="min-h-[40px] px-3 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg whitespace-nowrap">Not Recovered</button>
                    <button
                      type="button"
                      onClick={() => handleMarkContacted(item.lead.id)}
                      disabled={isMarked}
                      className="min-h-[40px] px-3.5 py-2 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isMarked ? 'Updated' : 'Mark Contacted'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onDraftFollowUp(item.lead, item.suggestedGoal)
                      }
                      className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      <span>Draft Follow-Up</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};
