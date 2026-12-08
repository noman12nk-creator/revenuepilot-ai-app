import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  Plus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/samplePresets';
import { analyzeCustomerReply, CustomerReplyAnalysis, generateFollowUpMessage } from '../services/aiService';
import { AutomationChannel, BusinessSettings, FollowUpStatus, Lead, LeadStage, SavedDraft } from '../types';
import { formatCurrency, formatRelativeDays, toLocalDateKey } from '../utils/analytics';

interface FollowUpViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  initialLeadId: string | null;
  initialGoal?: string;
  onSaveDraft: (leadId: string, draft: SavedDraft) => void;
  onUpdateFollowUpPlan: (leadId: string, status: FollowUpStatus, nextFollowUpAt: string) => void;
  onUpdateAutomationSettings: (leadId: string, settings: { enabled: boolean; paused: boolean; channel: AutomationChannel; whatsappOptIn: boolean; emailOptIn: boolean }) => void;
  onRecordRecoveryOutcome: (leadId: string, outcome: 'recovered' | 'not_recovered', recoveredRevenue?: number) => void;
  onAddLead: () => void;
}

const CHANNELS = ['WhatsApp / SMS', 'Email', 'Call Script'] as const;

const GOALS = [
  'Warm Quote Follow-Up',
  'Recurring Service Reminder',
  'Quick New Inquiry Reply',
  'Polite Win-Back',
] as const;

export const FollowUpView: React.FC<FollowUpViewProps> = ({
  settings,
  leads,
  initialLeadId,
  initialGoal,
  onSaveDraft,
  onUpdateFollowUpPlan,
  onUpdateAutomationSettings,
  onRecordRecoveryOutcome,
  onAddLead,
}) => {
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    initialLeadId || leads[0]?.id || ''
  );
  const [language, setLanguage] = useState<string>(settings.language || 'English');
  const [channel, setChannel] = useState<string>('WhatsApp / SMS');
  const [goal, setGoal] = useState<string>(initialGoal || 'Warm Quote Follow-Up');
  const [customNote, setCustomNote] = useState<string>('');

  const [subject, setSubject] = useState<string>('');
  const [messageBody, setMessageBody] = useState<string>('');
  const [englishTranslation, setEnglishTranslation] = useState<string>('');
  const [whyThisWorks, setWhyThisWorks] = useState<string>('');

  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [followUpStatus, setFollowUpStatus] = useState<FollowUpStatus>(leads[0]?.followUpStatus || 'pending');
  const [nextFollowUpAt, setNextFollowUpAt] = useState<string>(leads[0]?.nextFollowUpAt?.slice(0, 10) || '');
  const [customerReply, setCustomerReply] = useState<string>('');
  const [replyAnalysis, setReplyAnalysis] = useState<CustomerReplyAnalysis | null>(null);
  const [analyzingReply, setAnalyzingReply] = useState<boolean>(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  // Quick recipient fields when workspace has 0 saved leads
  const [quickName, setQuickName] = useState<string>('');
  const [quickService, setQuickService] = useState<string>('');
  const [quickValue, setQuickValue] = useState<string>('');

  const todayDate = toLocalDateKey();

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || leads[0] || null,
    [leads, selectedLeadId]
  );

  const dueLeads = useMemo(
    () => leads
      .filter((lead) =>
        lead.nextFollowUpAt &&
        lead.nextFollowUpAt.slice(0, 10) <= todayDate &&
        !['booked', 'closed'].includes(lead.followUpStatus || 'pending')
      )
      .sort((a, b) => (a.nextFollowUpAt || '').localeCompare(b.nextFollowUpAt || '')),
    [leads, todayDate]
  );

  const effectiveLead: Lead | null = useMemo(() => {
    if (selectedLead) return selectedLead;
    if (!quickName.trim() || !quickService.trim()) return null;
    const nowIso = new Date().toISOString();
    return {
      id: 'quick-draft',
      name: quickName.trim(),
      phone: '',
      email: '',
      service: quickService.trim(),
      stage: LeadStage.Quoted,
      estimatedValue: Math.max(0, Number(quickValue) || 0),
      createdAt: nowIso,
      lastContactedAt: nowIso,
      preferredLanguage: language,
      source: 'Direct Draft',
      notes: '',
    };
  }, [selectedLead, quickName, quickService, quickValue, language]);

  // Sync incoming lead selection from Dashboard / Opportunities / Leads
  useEffect(() => {
    if (initialLeadId && leads.some((l) => l.id === initialLeadId)) {
      setSelectedLeadId(initialLeadId);
    }
  }, [initialLeadId, leads]);

  useEffect(() => {
    if (initialGoal) {
      setGoal(initialGoal);
    }
  }, [initialGoal]);

  // Populate starter draft or saved draft ONLY when switching to a different customer ID.
  // Never overwrite the user's selected language automatically.
  const selectedId = selectedLead?.id || '';
  useEffect(() => {
    if (!selectedLead) return;
    setFollowUpStatus(selectedLead.followUpStatus || 'pending');
    setNextFollowUpAt(selectedLead.nextFollowUpAt?.slice(0, 10) || '');
    setError(null);
    setCustomerReply('');
    setReplyAnalysis(null);
    setReplyError(null);
    setCopied(false);
    setSavedNotice(false);

    if (selectedLead.lastDraft) {
      setSubject(selectedLead.lastDraft.subject || '');
      setMessageBody(selectedLead.lastDraft.message);
      setChannel(selectedLead.lastDraft.channel || 'WhatsApp / SMS');
      setEnglishTranslation('');
      setWhyThisWorks('Loaded your most recently saved draft for this customer.');
      return;
    }

    if (selectedLead.stage === LeadStage.Won && selectedLead.recurringIntervalDays) {
      setGoal('Recurring Service Reminder');
    } else if (selectedLead.stage === LeadStage.New) {
      setGoal('Quick New Inquiry Reply');
    } else if (!initialGoal) {
      setGoal('Warm Quote Follow-Up');
    }

    setSubject('');
    setMessageBody('');
    setEnglishTranslation('');
    setWhyThisWorks(
      'Choose your preferred language and format on the left, then click Generate AI Message.'
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const handleGenerate = async () => {
    if (!effectiveLead) {
      setError(
        'Enter a customer name and requested service (or add a lead) to generate a message.'
      );
      return;
    }
    const requestedLanguage = language;
    setGenerating(true);
    setError(null);
    setCopied(false);
    setSavedNotice(false);

    try {
      const result = await generateFollowUpMessage({
        business: settings,
        lead: effectiveLead,
        language: requestedLanguage,
        channel,
        goal,
        customNote,
      });
      setSubject(result.subject || '');
      setMessageBody(result.message || '');
      setEnglishTranslation(
        requestedLanguage === 'English' ? '' : result.englishTranslation || ''
      );
      setWhyThisWorks(result.whyThisWorks || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate AI follow-up right now.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = async () => {
    const fullText =
      channel === 'Email' && subject.trim()
        ? `${subject.trim()}\n\n${messageBody}`
        : messageBody;

    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = fullText;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    }
  };

  const canOpenChannel = channel === 'Email'
    ? Boolean(effectiveLead?.email)
    : Boolean(effectiveLead?.phone);

  const handleOpenChannel = () => {
    if (!effectiveLead || !messageBody.trim()) return;

    if (channel === 'Email' && effectiveLead.email) {
      const mailto = `mailto:${effectiveLead.email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`;
      window.location.href = mailto;
      return;
    }

    const phone = (effectiveLead.phone || '').replace(/[^\d]/g, '');
    if (!phone) return;

    if (channel === 'Call Script') {
      window.location.href = `tel:${phone}`;
      return;
    }

    const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(messageBody)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const handleRecordActualRevenue = () => {
    if (!selectedLead) return;
    const rawAmount = window.prompt(
      'Enter the actual revenue recovered (not the estimated pipeline value):',
      String(selectedLead.estimatedValue)
    );
    if (rawAmount === null) return;
    if (!rawAmount.trim()) {
      window.alert('Please enter the actual recovered amount.');
      return;
    }
    const amount = Number(rawAmount.trim());
    if (!Number.isFinite(amount) || amount < 0) {
      window.alert('Please enter a valid amount greater than or equal to zero.');
      return;
    }
    onRecordRecoveryOutcome(selectedLead.id, 'recovered', amount);
  };

  const handleMarkBookingNotRecovered = () => {
    if (!selectedLead) return;
    if (window.confirm('Mark this booking as not recovered?')) {
      onRecordRecoveryOutcome(selectedLead.id, 'not_recovered', 0);
    }
  };

  const handleSaveDraft = () => {
    if (!selectedLead || !messageBody.trim()) return;
    onSaveDraft(selectedLead.id, {
      subject: subject.trim(),
      message: messageBody,
      language,
      channel,
      savedAt: new Date().toISOString(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  const wordCount = useMemo(() => {
    const trimmed = messageBody.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [messageBody]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
            AI Follow-Up Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generate personalized messages, review them, or enable consent-based scheduled follow-ups per customer
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Manual drafts + consent-based scheduled delivery</span>
        </div>
      </div>

      {leads.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#0B192C]">
              No saved customer leads yet
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Add a customer lead to your pipeline to save drafts and track contact history, or enter quick recipient details below to generate a one-off AI message immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddLead}
            className="min-h-[38px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Customer Lead</span>
          </button>
        </div>
      )}

      {selectedLead && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Follow-up tracker</h2>
              <p className="mt-1 text-xs text-slate-500">Set the next follow-up date and keep the customer journey status accurate.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">{leads.filter((l) => l.nextFollowUpAt && l.nextFollowUpAt.slice(0, 10) < todayDate && !['booked', 'closed'].includes(l.followUpStatus || 'pending')).length} overdue</span>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">{dueLeads.filter((lead) => lead.nextFollowUpAt?.slice(0, 10) === todayDate).length} due today</span>
            </div>
          </div>
          {selectedLead?.stage === LeadStage.Won && !selectedLead.recoveryOutcome && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-emerald-900">Booking marked as won</p>
                <p className="mt-1 text-xs text-emerald-800">Record the actual amount recovered so RevenuePilot can measure real results.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleRecordActualRevenue} className="min-h-9 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white">
                  Record actual revenue
                </button>
                <button type="button" onClick={handleMarkBookingNotRecovered} className="min-h-9 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900">
                  Not recovered
                </button>
              </div>
            </div>
          )}
          {selectedLead?.recoveryOutcome === 'recovered' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              Actual recovered revenue recorded: <strong>{formatCurrency(selectedLead.recoveredRevenue || 0, {
                currencyCode: settings.currencyCode,
                currencySymbol: settings.currencySymbol,
              })}</strong>
            </div>
          )}
          {dueLeads.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600">Due follow-up queue</p>
              <div className="flex flex-wrap gap-2">
                {dueLeads.slice(0, 8).map((lead) => (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => setSelectedLeadId(lead.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${selectedLeadId === lead.id ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'}`}
                  >
                    <span className="block font-semibold">{lead.name}</span>
                    <span className="mt-0.5 block opacity-75">{lead.nextFollowUpAt?.slice(0, 10)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">AI customer reply intelligence</h3>
              <p className="mt-1 text-xs text-slate-600">Paste a customer's response. AI identifies buying intent and suggests the safest next step. It will not mark a booking as confirmed automatically.</p>
            </div>
            <textarea value={customerReply} onChange={(e) => { setCustomerReply(e.target.value); setReplyAnalysis(null); setReplyError(null); }} rows={3} maxLength={4000} placeholder="Paste the customer's email or message here..." className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-400" />
            <button type="button" disabled={analyzingReply || customerReply.trim().length < 3} onClick={async () => {
              setAnalyzingReply(true); setReplyError(null); setReplyAnalysis(null);
              try {
                const result = await analyzeCustomerReply({ customerName: selectedLead.name, service: selectedLead.service, businessName: settings.businessName, reply: customerReply.trim() });
                setReplyAnalysis(result);
              } catch (err) {
                setReplyError(err instanceof Error ? err.message : 'Could not analyze this reply.');
              } finally { setAnalyzingReply(false); }
            }} className="min-h-9 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {analyzingReply ? 'Analyzing reply...' : 'Analyze customer reply'}
            </button>
            {replyError && <p role="alert" className="text-xs text-rose-700">{replyError}</p>}
            {replyAnalysis && (
              <div className="rounded-lg border border-indigo-100 bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold capitalize text-indigo-800">{replyAnalysis.intent.replace(/_/g, ' ')}</span>
                  <span className="text-[11px] text-slate-500">{Math.round(replyAnalysis.confidence * 100)}% confidence</span>
                </div>
                <p className="text-sm text-slate-800">{replyAnalysis.summary}</p>
                <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recommended next step</p><p className="mt-1 text-sm text-slate-700">{replyAnalysis.recommendedAction}</p></div>
                <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Suggested reply</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{replyAnalysis.suggestedReply}</p></div>
                <button type="button" onClick={() => { setMessageBody(replyAnalysis.suggestedReply); setSubject(''); setChannel('WhatsApp / SMS'); setWhyThisWorks('Suggested by AI after analyzing the customer reply. Review before sending.'); }} className="min-h-9 rounded-lg border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-50">Use suggested reply in Follow-Up Studio</button>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setFollowUpStatus('replied'); onUpdateFollowUpPlan(selectedLead.id, 'replied', ''); }} className="min-h-9 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Mark as replied</button>
                  {replyAnalysis.intent === 'booking_confirmed' && (
                    <button type="button" onClick={() => { setFollowUpStatus('booked'); onUpdateFollowUpPlan(selectedLead.id, 'booked', ''); }} className="min-h-9 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800">Confirm booking status</button>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Scheduled automation</h3>
              <p className="mt-1 text-xs text-slate-500">Email follow-ups send only when enabled, due, and explicitly opted in. Active subscription and verified email setup are also required. WhatsApp automation is not part of this launch.</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={Boolean(selectedLead.automationEnabled)} onChange={(e) => onUpdateAutomationSettings(selectedLead.id, { enabled: e.target.checked, paused: Boolean(selectedLead.automationPaused), channel: 'email', whatsappOptIn: Boolean(selectedLead.whatsappOptIn), emailOptIn: Boolean(selectedLead.emailOptIn) })} />
              Enable scheduled follow-ups
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={Boolean(selectedLead.automationPaused)} onChange={(e) => onUpdateAutomationSettings(selectedLead.id, { enabled: Boolean(selectedLead.automationEnabled), paused: e.target.checked, channel: 'email', whatsappOptIn: Boolean(selectedLead.whatsappOptIn), emailOptIn: Boolean(selectedLead.emailOptIn) })} />
              Pause automation
            </label>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Launch channel: <span className="font-semibold text-slate-800">Email</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={Boolean(selectedLead.emailOptIn)} onChange={(e) => onUpdateAutomationSettings(selectedLead.id, { enabled: Boolean(selectedLead.automationEnabled), paused: Boolean(selectedLead.automationPaused), channel: 'email', whatsappOptIn: Boolean(selectedLead.whatsappOptIn), emailOptIn: e.target.checked })} className="mt-0.5" />
                Customer has explicitly opted in to receive follow-up emails
              </label>
            </div>
            {selectedLead.automationEnabled && !selectedLead.automationPaused && !(selectedLead.automationChannel === 'email' ? selectedLead.emailOptIn && selectedLead.email : selectedLead.whatsappOptIn && /^\+[1-9]\d{7,14}$/.test(selectedLead.phone.replace(/[^\d+]/g, ''))) && (
              <p className="text-xs text-amber-700">Not ready to send: confirm channel consent and a valid destination.</p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <div>
              <label htmlFor="follow-up-status" className="block text-xs font-medium text-slate-600 mb-1.5">Customer status</label>
              <select id="follow-up-status" value={followUpStatus} onChange={(e) => setFollowUpStatus(e.target.value as FollowUpStatus)} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="pending">Pending follow-up</option>
                <option value="draft_ready">Draft prepared</option>
                <option value="contacted">Message sent / contacted</option>
                <option value="replied">Customer replied</option>
                <option value="booked">Booking confirmed</option>
                <option value="closed">Closed / no further action</option>
              </select>
            </div>
            <div>
              <label htmlFor="next-follow-up-date" className="block text-xs font-medium text-slate-600 mb-1.5">Next follow-up date</label>
              <input id="next-follow-up-date" type="date" value={nextFollowUpAt} onChange={(e) => setNextFollowUpAt(e.target.value)} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" />
            </div>
            <button type="button" onClick={() => onUpdateFollowUpPlan(selectedLead.id, followUpStatus, nextFollowUpAt)} className="min-h-10 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">Save plan</button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Configuration Column */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
          {selectedLead ? (
            <div>
              <label
                htmlFor="followup-customer"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                1. Select Customer
              </label>
              <select
                id="followup-customer"
                value={selectedLead.id}
                onChange={(e) => setSelectedLeadId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} — {l.stage} ({formatCurrency(l.estimatedValue, settings)})
                  </option>
                ))}
              </select>

              {/* Unboxed Customer Context Summary */}
              <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                <p className="font-medium text-slate-900">{selectedLead.service}</p>
                <p>
                  Stage: {selectedLead.stage} · Value:{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-800">
                    {formatCurrency(selectedLead.estimatedValue, settings)}
                  </span>{' '}
                  · Last contact {formatRelativeDays(selectedLead.lastContactedAt)}
                </p>
                {selectedLead.notes && (
                  <p className="text-slate-500">Notes: {selectedLead.notes}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-700">
                1. Quick Recipient Details
              </p>
              <div>
                <label
                  htmlFor="quick-customer-name"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Customer Name *
                </label>
                <input
                  id="quick-customer-name"
                  type="text"
                  value={quickName}
                  onChange={(e) => setQuickName(e.target.value)}
                  placeholder="Enter customer name"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="quick-service-name"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Requested Service *
                  </label>
                  <input
                    id="quick-service-name"
                    type="text"
                    value={quickService}
                    onChange={(e) => setQuickService(e.target.value)}
                    placeholder="e.g. Home Inspection"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quick-quote-value"
                    className="block text-xs font-medium text-slate-600 mb-1"
                  >
                    Quote Amount ({settings.currencyCode})
                  </label>
                  <input
                    id="quick-quote-value"
                    type="number"
                    min="0"
                    step="1"
                    value={quickValue}
                    onChange={(e) => setQuickValue(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="followup-language"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                2. Message Language
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="followup-language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="followup-goal"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                3. Follow-Up Goal
              </label>
              <select
                id="followup-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {GOALS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              4. Format / Channel
            </span>
            <div
              role="group"
              aria-label="Message Format"
              className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {CHANNELS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setChannel(ch)}
                  className={`min-h-[36px] px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                    channel === ch
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="followup-custom"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              5. Optional Offer or Availability Note
            </label>
            <input
              id="followup-custom"
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder="e.g. Open slot Thursday at 10am, or 10% repeat discount"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="w-full min-h-[44px] px-4 py-2.5 bg-[#0B192C] hover:bg-slate-800 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {generating
                ? `Drafting in ${language}...`
                : `Generate AI Message (${language})`}
            </span>
          </button>
        </section>

        {/* Right Editable Composer & Manual Copy Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
                Editable Customer Message
              </h2>
              <p className="text-xs text-slate-500">
                To: {effectiveLead ? effectiveLead.name : 'Recipient'} · {channel} · {language}
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              {wordCount} words · {messageBody.length} chars
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          {channel === 'Email' && (
            <div>
              <label
                htmlFor="draft-subject"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Email Subject Line
              </label>
              <input
                id="draft-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="draft-body"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Message Body (Edit freely before copying)
            </label>
            <textarea
              id="draft-body"
              rows={7}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder={`Click "Generate AI Message (${language})" to create a personalized message in ${language}, or write your own draft here...`}
              className="w-full p-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {englishTranslation && language !== 'English' && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-slate-700">
                English Verification Translation
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {englishTranslation}
              </p>
            </div>
          )}

          {whyThisWorks && (
            <p className="text-xs text-slate-500 leading-relaxed">
              <strong className="font-semibold text-slate-700">
                Conversion Note:
              </strong>{' '}
              {whyThisWorks}
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Paste into WhatsApp, SMS, or your email client—nothing is sent automatically.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              {selectedLead && (
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  disabled={!messageBody.trim()}
                  className="min-h-[42px] px-4 py-2 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {savedNotice ? 'Draft Saved' : 'Save Draft'}
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenChannel}
                disabled={!canOpenChannel || !messageBody.trim()}
                className="min-h-[42px] px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
              >
                {channel === 'Email' ? 'Open Email Draft' : channel === 'Call Script' ? 'Call Customer' : 'Open WhatsApp'}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!messageBody.trim()}
                className="min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Copied to Clipboard</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Message</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
