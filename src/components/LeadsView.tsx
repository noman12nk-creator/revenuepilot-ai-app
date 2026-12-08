import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  MessageSquareText,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { BusinessSettings, Lead, LeadStage } from '../types';
import {
  exportLeadsToCsv,
  formatCurrency,
  formatRelativeDays,
  toLocalDateKey,
} from '../utils/analytics';

interface LeadsViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  selectedStageFilter: LeadStage | 'All';
  onChangeStageFilter: (stage: LeadStage | 'All') => void;
  onAddLead: () => void;
  onEditLead: (lead: Lead) => void;
  onUpdateLeadStage: (leadId: string, newStage: LeadStage) => void;
  onDeleteLead: (leadId: string) => void;
  onDraftFollowUp: (lead: Lead) => void;
}

const FILTER_STAGES: Array<LeadStage | 'All'> = [
  'All',
  LeadStage.New,
  LeadStage.Contacted,
  LeadStage.Quoted,
  LeadStage.Won,
  LeadStage.Lost,
];

export const LeadsView: React.FC<LeadsViewProps> = ({
  settings,
  leads,
  selectedStageFilter,
  onChangeStageFilter,
  onAddLead,
  onEditLead,
  onUpdateLeadStage,
  onDeleteLead,
  onDraftFollowUp,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'value' | 'name'>('recent');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const todayDate = toLocalDateKey();

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = { All: leads.length };
    for (const s of Object.values(LeadStage)) {
      counts[s] = 0;
    }
    for (const lead of leads) {
      counts[lead.stage] = (counts[lead.stage] || 0) + 1;
    }
    return counts;
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = leads.filter((lead) => {
      if (selectedStageFilter !== 'All' && lead.stage !== selectedStageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.service.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.notes.toLowerCase().includes(q) ||
        lead.source.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'value') {
        return b.estimatedValue - a.estimatedValue;
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return (
        new Date(b.lastContactedAt).getTime() -
        new Date(a.lastContactedAt).getTime()
      );
    });
  }, [leads, selectedStageFilter, searchQuery, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
            Lead Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track inquiries from first contact through quote and repeat customer retention
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => exportLeadsToCsv(leads, settings.businessName)}
            disabled={leads.length === 0}
            className="min-h-[40px] px-3.5 py-2 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={onAddLead}
            className="min-h-[40px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Lead</span>
          </button>
        </div>
      </div>

      {/* Search, Stage Segmented Filter & Sort Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer name, service, phone, email, or notes..."
              aria-label="Search customers"
              className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="lead-sort" className="text-xs text-slate-500 whitespace-nowrap">
              Sort by:
            </label>
            <select
              id="lead-sort"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'recent' | 'value' | 'name')
              }
              className="h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="recent">Recent Contact</option>
              <option value="value">Highest Value</option>
              <option value="name">Customer Name (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Interactive Stage Filter Tabs */}
        <div className="overflow-x-auto pb-0.5">
          <div
            role="group"
            aria-label="Filter by Pipeline Stage"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {FILTER_STAGES.map((stage) => {
              const active = selectedStageFilter === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  onClick={() => onChangeStageFilter(stage)}
                  className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{stage}</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {stageCounts[stage] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Data Grid / Mobile List */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {leads.length === 0 ? (
          <div className="p-12 text-center">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              No customer leads yet
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Log your first customer inquiry to track quote follow-ups, recurring service intervals, and potential revenue.
            </p>
            <button
              type="button"
              onClick={onAddLead}
              className="mt-5 min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Lead</span>
            </button>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-base font-semibold text-slate-900">
              No leads match your current filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search query or switching pipeline stages.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                onChangeStageFilter('All');
              }}
              className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop High-Density Table */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-6 pr-4">Customer</th>
                    <th className="py-3 px-4">Service & Notes</th>
                    <th className="py-3 px-4">Stage</th>
                    <th className="py-3 px-4 text-right">Est. Value</th>
                    <th className="py-3 px-4">Last Activity</th>
                    <th className="py-3 pl-4 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredLeads.map((lead) => {
                    const confirmingDelete = confirmDeleteId === lead.id;
                    return (
                      <tr
                        key={lead.id}
                        className="hover:bg-slate-50/80 transition-colors align-top"
                      >
                        <td className="py-3.5 pl-6 pr-4">
                          <p className="font-semibold text-slate-900">
                            {lead.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                            {lead.phone || lead.email || 'No phone listed'}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {lead.preferredLanguage} · {lead.source}
                            {lead.isSample ? ' · Sample data' : ''}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <p className="font-medium text-slate-800">
                            {lead.service}
                          </p>
                          {lead.notes && (
                            <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                              {lead.notes}
                            </p>
                          )}
                          {lead.recurringIntervalDays && (
                            <p className="mt-1 text-xs text-slate-400 font-mono tabular-nums">
                              Repeats every {lead.recurringIntervalDays}d
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <select
                            aria-label={`Change stage for ${lead.name}`}
                            value={lead.stage}
                            onChange={(e) =>
                              onUpdateLeadStage(
                                lead.id,
                                e.target.value as LeadStage
                              )
                            }
                            className={`h-8 px-2.5 rounded-md border text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                              lead.stage === LeadStage.Won
                                ? 'border-emerald-300 text-emerald-800'
                                : lead.stage === LeadStage.Quoted
                                ? 'border-slate-300 text-[#0B192C]'
                                : lead.stage === LeadStage.Lost
                                ? 'border-slate-200 text-slate-500'
                                : 'border-slate-300 text-slate-700'
                            }`}
                          >
                            {Object.values(LeadStage).map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {formatCurrency(lead.estimatedValue, settings)}
                        </td>

                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                          <p>{formatRelativeDays(lead.lastContactedAt)}</p>
                          {lead.lastServiceDate && (
                            <p className="mt-0.5 text-slate-400">
                              Serviced {formatRelativeDays(lead.lastServiceDate)}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-500 capitalize">
                            Follow-up: {(lead.followUpStatus || 'pending').replace('_', ' ')}
                          </p>
                          {lead.nextFollowUpAt && (
                            <p className={`mt-0.5 text-[11px] font-medium ${lead.nextFollowUpAt.slice(0, 10) < todayDate ? 'text-rose-600' : lead.nextFollowUpAt.slice(0, 10) === todayDate ? 'text-amber-700' : 'text-slate-400'}`}>
                              Due {lead.nextFollowUpAt.slice(0, 10)}
                            </p>
                          )}
                        </td>

                        <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteLead(lead.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-8 px-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded-md transition-colors"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-8 px-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-md transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onDraftFollowUp(lead)}
                                className="h-8 px-2.5 bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-800 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5"
                              >
                                <MessageSquareText className="w-3.5 h-3.5" />
                                <span>Follow Up</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditLead(lead)}
                                aria-label={`Edit ${lead.name}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(lead.id)}
                                aria-label={`Delete ${lead.name}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Touch-Ergonomic Rows */}
            <div className="lg:hidden divide-y divide-slate-200">
              {filteredLeads.map((lead) => {
                const confirmingDelete = confirmDeleteId === lead.id;
                return (
                  <div key={lead.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-base font-semibold text-slate-900 truncate">
                          {lead.name}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {lead.service}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {lead.preferredLanguage} ·{' '}
                          {formatRelativeDays(lead.lastContactedAt)}
                          {lead.isSample ? ' · Sample data' : ''}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-base font-semibold text-slate-900 shrink-0">
                        {formatCurrency(lead.estimatedValue, settings)}
                      </span>
                    </div>

                    {lead.notes && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {lead.notes}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600 capitalize">
                        Follow-up: {(lead.followUpStatus || 'pending').replace('_', ' ')}
                      </span>
                      {lead.nextFollowUpAt && (
                        <span className={`rounded-full px-2.5 py-1 font-medium ${lead.nextFollowUpAt.slice(0, 10) < todayDate ? 'bg-rose-50 text-rose-700' : lead.nextFollowUpAt.slice(0, 10) === todayDate ? 'bg-amber-50 text-amber-700' : 'bg-slate-50 text-slate-500'}`}>
                          Due {lead.nextFollowUpAt.slice(0, 10)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <select
                        aria-label={`Change stage for ${lead.name}`}
                        value={lead.stage}
                        onChange={(e) =>
                          onUpdateLeadStage(lead.id, e.target.value as LeadStage)
                        }
                        className="min-h-[40px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800"
                      >
                        {Object.values(LeadStage).map((s) => (
                          <option key={s} value={s}>
                            Stage: {s}
                          </option>
                        ))}
                      </select>

                      {confirmingDelete ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteLead(lead.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] px-3 bg-red-600 text-white text-xs font-medium rounded-lg"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] px-3 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onDraftFollowUp(lead)}
                            className="min-h-[40px] px-3.5 bg-emerald-600 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5"
                          >
                            <MessageSquareText className="w-3.5 h-3.5" />
                            <span>Follow Up</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditLead(lead)}
                            aria-label={`Edit ${lead.name}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lead.id)}
                            aria-label={`Delete ${lead.name}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
