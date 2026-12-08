import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/samplePresets';
import { AutomationChannel, BusinessSettings, Lead, LeadStage } from '../types';

interface LeadModalProps {
  isOpen: boolean;
  editingLead: Lead | null;
  settings: BusinessSettings;
  onClose: () => void;
  onSave: (leadData: Omit<Lead, 'id' | 'createdAt'>, existingId?: string) => void;
}

const LEAD_SOURCES = [
  'Google Search',
  'Website Form',
  'WhatsApp Inquiry',
  'Phone Call',
  'Referral',
  'Instagram',
  'Walk-In',
];

export const LeadModal: React.FC<LeadModalProps> = ({
  isOpen,
  editingLead,
  settings,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [service, setService] = useState('');
  const [stage, setStage] = useState<LeadStage>(LeadStage.New);
  const [estimatedValue, setEstimatedValue] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState(settings.language);
  const [source, setSource] = useState('Website Form');
  const [lastContactedDate, setLastContactedDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [lastServiceDate, setLastServiceDate] = useState('');
  const [recurringDays, setRecurringDays] = useState('');
  const [notes, setNotes] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [automationEnabled, setAutomationEnabled] = useState(false);
  const [automationPaused, setAutomationPaused] = useState(false);
  const [automationChannel, setAutomationChannel] = useState<AutomationChannel>('whatsapp');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError(null);
    if (editingLead) {
      setName(editingLead.name);
      setService(editingLead.service);
      setStage(editingLead.stage);
      setEstimatedValue(String(editingLead.estimatedValue));
      setPhone(editingLead.phone);
      setEmail(editingLead.email);
      setPreferredLanguage(editingLead.preferredLanguage || settings.language);
      setSource(editingLead.source || 'Website Form');
      setLastContactedDate(editingLead.lastContactedAt.slice(0, 10));
      setLastServiceDate(
        editingLead.lastServiceDate
          ? editingLead.lastServiceDate.slice(0, 10)
          : ''
      );
      setRecurringDays(
        editingLead.recurringIntervalDays
          ? String(editingLead.recurringIntervalDays)
          : ''
      );
      setNotes(editingLead.notes || '');
      setLostReason(editingLead.lostReason || '');
      setAutomationEnabled(Boolean(editingLead.automationEnabled));
      setAutomationPaused(Boolean(editingLead.automationPaused));
      setAutomationChannel(editingLead.automationChannel || 'whatsapp');
      setWhatsappOptIn(Boolean(editingLead.whatsappOptIn));
      setEmailOptIn(Boolean(editingLead.emailOptIn));
    } else {
      setName('');
      setService('');
      setStage(LeadStage.New);
      setEstimatedValue('');
      setPhone('');
      setEmail('');
      setPreferredLanguage(settings.language || 'English');
      setSource('Website Form');
      setLastContactedDate(new Date().toISOString().slice(0, 10));
      setLastServiceDate('');
      setRecurringDays('');
      setNotes('');
      setLostReason('');
      setAutomationEnabled(false);
      setAutomationPaused(false);
      setAutomationChannel('whatsapp');
      setWhatsappOptIn(false);
      setEmailOptIn(false);
    }
  }, [isOpen, editingLead, settings.language]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !service.trim()) {
      setValidationError('Customer name and requested service are required.');
      return;
    }

    const numericValue = Math.max(0, Number(estimatedValue) || 0);
    const parsedRecurring = recurringDays ? Number(recurringDays) : undefined;

    onSave(
      {
        name: name.trim(),
        service: service.trim(),
        stage,
        estimatedValue: numericValue,
        phone: phone.trim(),
        email: email.trim(),
        preferredLanguage,
        source,
        lastContactedAt: lastContactedDate
          ? new Date(`${lastContactedDate}T12:00:00`).toISOString()
          : new Date().toISOString(),
        lastServiceDate: lastServiceDate
          ? new Date(`${lastServiceDate}T12:00:00`).toISOString()
          : undefined,
        recurringIntervalDays:
          parsedRecurring && parsedRecurring > 0 ? parsedRecurring : undefined,
        notes: notes.trim(),
        lostReason: stage === LeadStage.Lost ? lostReason.trim() : undefined,
        isSample: false,
        lastDraft: editingLead?.lastDraft,
        automationEnabled,
        automationPaused,
        automationChannel,
        whatsappOptIn,
        emailOptIn,
      },
      editingLead?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-modal-title"
    >
      <div className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2
            id="lead-modal-title"
            className="font-display text-lg font-semibold text-[#0B192C]"
          >
            {editingLead ? 'Edit Customer Lead' : 'Add Customer Lead'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {validationError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {validationError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Jordan Taylor"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Service Requested *
              </label>
              <input
                type="text"
                required
                value={service}
                onChange={(e) => setService(e.target.value)}
                placeholder="e.g. Deep Home Clean (3 Bed)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pipeline Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as LeadStage)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {Object.values(LeadStage).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estimated Value ({settings.currencyCode})
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                placeholder="e.g. 250"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Language
              </label>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Phone / WhatsApp
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 010-2400"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@example.com"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Inquiry Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {LEAD_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Last Contact Date
              </label>
              <input
                type="date"
                value={lastContactedDate}
                onChange={(e) => setLastContactedDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Repeat Cycle (Days)
              </label>
              <input
                type="number"
                min="0"
                placeholder="e.g. 30"
                value={recurringDays}
                onChange={(e) => setRecurringDays(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {stage === LeadStage.Won && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Last Completed Service Date (for recurring gap detection)
              </label>
              <input
                type="date"
                value={lastServiceDate}
                onChange={(e) => setLastServiceDate(e.target.value)}
                className="w-full sm:w-1/2 h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          {stage === LeadStage.Lost && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Reason Lost
              </label>
              <input
                type="text"
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value)}
                placeholder="e.g. Schedule mismatch or chose competitor"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Automated follow-up</h3>
              <p className="mt-1 text-xs text-slate-600">Automation only sends when enabled, the selected channel has explicit customer consent, and a follow-up date is due. You remain responsible for collecting and recording valid consent.</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input type="checkbox" checked={automationEnabled} onChange={(e) => setAutomationEnabled(e.target.checked)} />
              Enable scheduled follow-ups for this customer
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-800">
              <input type="checkbox" checked={automationPaused} onChange={(e) => setAutomationPaused(e.target.checked)} />
              Pause automation
            </label>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery channel</label>
              <select value={automationChannel} onChange={(e) => setAutomationChannel(e.target.value as AutomationChannel)} className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} className="mt-0.5" />
                Customer has explicitly opted in to WhatsApp follow-ups
              </label>
              <label className="flex items-start gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={emailOptIn} onChange={(e) => setEmailOptIn(e.target.checked)} className="mt-0.5" />
                Customer has explicitly opted in to email follow-ups
              </label>
            </div>
            {automationEnabled && !automationPaused && !(automationChannel === 'whatsapp' ? whatsappOptIn && phone.trim() : emailOptIn && email.trim()) && (
              <p className="text-xs text-amber-700">Automation is enabled but will not send until the selected channel has valid contact details and recorded opt-in.</p>
            )}
          </section>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Customer Notes & Preferences
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Property details, preferred appointment days, special requests..."
              className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap"
            >
              {editingLead ? 'Save Changes' : 'Add Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
