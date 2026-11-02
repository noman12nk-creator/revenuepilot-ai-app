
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
import {
  generateFollowUpMessage,
  scheduleAutomationTask,
} from '../services/aiService';
import { BusinessSettings, Lead, LeadStage, SavedDraft } from '../types';
import { formatCurrency, formatRelativeDays } from '../utils/analytics';

interface FollowUpViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  initialLeadId: string | null;
  initialGoal?: string;
  onSaveDraftAndLogContact: (leadId: string, draft: SavedDraft) => void;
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
  onSaveDraftAndLogContact,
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

  const [scheduledAt, setScheduledAt] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [scheduleNotice, setScheduleNotice] = useState('');

  // Quick recipient fields when workspace has 0 saved leads
  const [quickName, setQuickName] = useState<string>('');
  const [quickService, setQuickService] = useState<string>('');
  const [quickValue, setQuickValue] = useState<string>('');

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || leads[0] || null,
    [leads, selectedLeadId]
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

  // Populate starter draft or saved draft ONLY when switching customer ID.
  const selectedId = selectedLead?.id || '';

  useEffect(() => {
    if (!selectedLead) return;

    setError(null);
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

  // Save draft and log contact
  const handleSaveAndMarkContacted = () => {
    if (!selectedLead || !messageBody.trim()) return;

    onSaveDraftAndLogContact(selectedLead.id, {
      subject: subject.trim(),
      message: messageBody,
      language,
      channel,
      savedAt: new Date().toISOString(),
    });

    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  // Schedule a follow-up task. This only queues a task; it does not send a message.
  const handleScheduleFollowUp = async () => {
    if (!selectedLead || selectedLead.id === 'quick-draft') {
      setError('Please select a saved customer lead.');
      return;
    }

    if (!messageBody.trim()) {
      setError('Generate or write a message first.');
      return;
    }

    if (channel === 'Call Script') {
      setError('Call Scripts cannot be scheduled.');
      return;
    }

    const recipient =
      channel === 'Email' ? selectedLead.email : selectedLead.phone;

    if (!recipient?.trim()) {
      setError(
        channel === 'Email'
          ? 'This customer has no email address saved.'
          : 'This customer has no phone number saved.'
      );
      return;
    }

    if (!scheduledAt) {
      setError('Please select a date and time.');
      return;
    }

    setScheduling(true);
    setError(null);
    setScheduleNotice('');

    try {
      const result = await scheduleAutomationTask({
        leadId: selectedLead.id,
        channel: channel === 'Email' ? 'email' : 'whatsapp',
        type: 'follow_up',
        scheduledAt: new Date(scheduledAt).toISOString(),
        message: messageBody.trim(),
        subject: channel === 'Email' ? subject.trim() : undefined,
      });

      setScheduleNotice(
        `Task queued successfully. Task ID: ${result.taskId}`
      );
      setScheduledAt('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not schedule this follow-up.'
      );
    } finally {
      setScheduling(false);
    }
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
            Generate personalized messages in 10 languages, edit freely, and copy when ready
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Manual review mode — messages never send automatically</span>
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

          {selectedLead && channel !== 'Call Script' && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Schedule Automatic Follow-Up
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Save this message as a scheduled task for the selected customer.
                </p>
              </div>

              <div>
                <label
                  htmlFor="followup-schedule-time"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Schedule Date & Time
                </label>

                <input
                  id="followup-schedule-time"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  min={new Date(
                    Date.now() - new Date().getTimezoneOffset() * 60000
                  ).toISOString().slice(0, 16)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <button
                type="button"
                onClick={handleScheduleFollowUp}
                disabled={scheduling || !messageBody.trim()}
                className="w-full min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
              >
                {scheduling ? 'Saving Scheduled Task...' : 'Schedule Follow-Up'}
              </button>

              {scheduleNotice && (
                <p className="text-xs text-emerald-800 break-words">
                  {scheduleNotice}
                </p>
              )}

              <p className="text-xs text-slate-600">
                Queue scheduling only. Automatic delivery will remain disabled until provider integration and customer consent verification are complete.
              </p>
            </div>
          )}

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
                  onClick={handleSaveAndMarkContacted}
                  disabled={!messageBody.trim()}
                  className="min-h-[42px] px-4 py-2 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  {savedNotice ? 'Saved & Logged Contact' : 'Save Draft & Log Contact'}
                </button>
              )}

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
