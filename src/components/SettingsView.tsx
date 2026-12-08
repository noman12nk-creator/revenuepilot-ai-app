import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Cloud, Download, Eye, LogOut, RefreshCw, RotateCcw } from 'lucide-react';
import {
  CURRENCY_OPTIONS,
  DEFAULT_PLACEHOLDER_BUSINESS_NAME,
  INDUSTRY_OPTIONS,
  INDUSTRY_PRESETS,
  IndustryPreset,
  SUPPORTED_LANGUAGES,
} from '../data/samplePresets';
import { BusinessSettings, IndustryType, Lead } from '../types';
import { exportLeadsToCsv } from '../utils/analytics';

interface LaunchReadinessReport {
  status: 'ok' | 'attention_required';
  automationEnabled: boolean;
  emailAutomationReady: boolean;
  checks: Record<string, { configured: boolean; requiredFor: string }>;
}

interface SettingsViewProps {
  settings: BusinessSettings;
  leads: Lead[];
  userEmail?: string | null;
  isDemoMode?: boolean;
  onExitDemoMode?: () => void;
  onSaveSettings: (updated: BusinessSettings) => void;
  onLoadIndustryPreset: (preset: IndustryPreset) => void;
  onClearSampleData: () => void;
  onResetDefaultDemo: () => void;
  onSignOut?: () => void;
}

function getInitialBusinessNameInput(
  name: string,
  isDemoMode: boolean
): string {
  if (!isDemoMode && name === DEFAULT_PLACEHOLDER_BUSINESS_NAME) {
    return '';
  }
  return name;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  leads,
  userEmail,
  isDemoMode = false,
  onExitDemoMode,
  onSaveSettings,
  onLoadIndustryPreset,
  onClearSampleData,
  onResetDefaultDemo,
  onSignOut,
}) => {
  const [businessName, setBusinessName] = useState(() =>
    getInitialBusinessNameInput(settings.businessName, isDemoMode)
  );
  const [ownerName, setOwnerName] = useState(settings.ownerName);
  const [industry, setIndustry] = useState<IndustryType>(settings.industry);
  const [country, setCountry] = useState(settings.country);
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [language, setLanguage] = useState(settings.language);

  const [savedBanner, setSavedBanner] = useState(false);
  const [confirmPresetId, setConfirmPresetId] = useState<string | null>(null);
  const [confirmClearSample, setConfirmClearSample] = useState(false);

  const [readiness, setReadiness] = useState<LaunchReadinessReport | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(true);
  const [readinessError, setReadinessError] = useState('');

  const refreshReadiness = async () => {
    setReadinessLoading(true);
    setReadinessError('');
    try {
      const response = await fetch('/api/health/readiness', { cache: 'no-store' });
      if (!response.ok) throw new Error('Readiness check is temporarily unavailable.');
      const report = (await response.json()) as LaunchReadinessReport;
      setReadiness(report);
    } catch {
      setReadinessError('Could not load live configuration status. Check again after the app server is deployed.');
    } finally {
      setReadinessLoading(false);
    }
  };

  useEffect(() => {
    void refreshReadiness();
  }, []);

  useEffect(() => {
    setBusinessName(
      getInitialBusinessNameInput(settings.businessName, isDemoMode)
    );
    setOwnerName(settings.ownerName);
    setIndustry(settings.industry);
    setCountry(settings.country);
    setCurrencyCode(settings.currencyCode);
    setLanguage(settings.language);
  }, [settings, isDemoMode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedCurrency =
      CURRENCY_OPTIONS.find((c) => c.code === currencyCode) ||
      CURRENCY_OPTIONS[0];

    onSaveSettings({
      businessName: businessName.trim() || DEFAULT_PLACEHOLDER_BUSINESS_NAME,
      ownerName: ownerName.trim() || 'Account Owner',
      industry,
      country: country.trim() || 'United States',
      currencyCode: matchedCurrency.code,
      currencySymbol: matchedCurrency.symbol,
      language,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const sampleLeadsCount = leads.filter((l) => l.isSample).length;

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0B192C] text-balance">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure your business identity, currency, default AI output language, and optional demo previews
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4" aria-live="polite">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">Launch Readiness</h2>
            <p className="text-xs text-slate-500 mt-0.5">Live server-side checks. Secret values are never displayed.</p>
          </div>
          <button type="button" onClick={() => void refreshReadiness()} disabled={readinessLoading} className="min-h-[34px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50">
            <RefreshCw className={`w-3.5 h-3.5 ${readinessLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
        {readinessLoading ? (
          <p className="text-sm text-slate-500">Checking launch configuration…</p>
        ) : readinessError ? (
          <p className="text-sm text-amber-700 flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />{readinessError}</p>
        ) : readiness ? (
          <>
            <div className={`rounded-lg px-3.5 py-3 flex items-center gap-2 text-sm font-medium ${readiness.status === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
              {readiness.status === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {Object.values(readiness.checks).every((check) => check.configured) ? 'All tracked launch integrations are configured' : 'Some launch integrations still need setup'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(readiness.checks).map(([key, check]) => (
                <div key={key} className="flex items-center justify-between gap-3 border border-slate-100 rounded-lg px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800">{check.requiredFor}</p>
                    <p className="text-[11px] text-slate-500">{key}</p>
                  </div>
                  <span className={`text-[11px] font-semibold whitespace-nowrap ${check.configured ? 'text-emerald-700' : 'text-amber-700'}`}>{check.configured ? 'Configured' : 'Missing'}</span>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Email automation: {readiness.emailAutomationReady ? 'configuration complete' : 'not ready'} · Scheduler: {readiness.automationEnabled ? 'enabled' : 'disabled'}
            </p>
          </>
        ) : null}
      </section>

      {/* Business Profile Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="pb-3 border-b border-slate-100">
          <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
            Business Profile &amp; Localization
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Used across dashboard metrics, currency formatting, and AI customer follow-ups
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="setting-business-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Business Name
            </label>
            <input
              id="setting-business-name"
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Enter your business name"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="setting-owner-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Owner or Sender Name
            </label>
            <input
              id="setting-owner-name"
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Enter owner or sender name"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="setting-industry"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Service Industry
            </label>
            <select
              id="setting-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value as IndustryType)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {INDUSTRY_OPTIONS.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="setting-country"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Country / Region
            </label>
            <input
              id="setting-country"
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="e.g. United States, UK, UAE, Australia"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label
              htmlFor="setting-currency"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Currency
            </label>
            <select
              id="setting-currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {CURRENCY_OPTIONS.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="setting-language"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Default Workspace &amp; AI Language
            </label>
            <select
              id="setting-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
          <span className="text-xs text-slate-500">
            {isDemoMode
              ? 'Demo Mode: changes apply only to this temporary preview and are never saved to Cloud Firestore.'
              : 'Changes sync automatically across your devices via Cloud Firestore.'}
          </span>
          <button
            type="submit"
            className="min-h-[42px] px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            {savedBanner ? (
              <>
                <Check className="w-4 h-4" />
                <span>Settings Saved</span>
              </>
            ) : (
              <span>Save Settings</span>
            )}
          </button>
        </div>
      </form>

      {/* Explicit Non-Destructive Demo Mode & Data Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#0B192C]">
              Interactive Demo Mode (Separate from Your Workspace)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Preview sample industry pipelines in temporary memory. Demo Mode never writes to or overwrites your Cloud Firestore records.
            </p>
          </div>

          {isDemoMode && onExitDemoMode && (
            <button
              type="button"
              onClick={onExitDemoMode}
              className="min-h-[36px] px-3.5 py-1.5 bg-amber-900 hover:bg-amber-950 text-white text-xs font-medium rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
            >
              Exit Demo Mode
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {INDUSTRY_PRESETS.map((preset) => {
            const isConfirming = confirmPresetId === preset.id;
            return (
              <div
                key={preset.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {preset.label} — {preset.settings.businessName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {preset.description} · {preset.settings.currencyCode}
                  </p>
                </div>

                {isConfirming ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadIndustryPreset(preset);
                        setConfirmPresetId(null);
                      }}
                      className="min-h-[36px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      Start Temporary Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPresetId(null)}
                      className="min-h-[36px] px-3 py-1.5 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmPresetId(preset.id)}
                    className="min-h-[36px] px-3.5 py-1.5 border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium rounded-lg transition-colors self-start sm:self-auto inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-500" />
                    <span>Preview in Demo Mode</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => exportLeadsToCsv(leads, settings.businessName)}
              disabled={leads.length === 0}
              className="min-h-[38px] px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Leads CSV</span>
            </button>

            {isDemoMode && (
              <button
                type="button"
                onClick={onResetDefaultDemo}
                className="min-h-[38px] px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Preview</span>
              </button>
            )}
          </div>

          {!isDemoMode && sampleLeadsCount > 0 && (
            <div>
              {confirmClearSample ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearSampleData();
                      setConfirmClearSample(false);
                    }}
                    className="min-h-[38px] px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-medium rounded-lg whitespace-nowrap"
                  >
                    Confirm Clear Sample Leads
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearSample(false)}
                    className="min-h-[38px] px-3 py-2 border border-slate-200 text-slate-700 text-xs font-medium rounded-lg whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearSample(true)}
                  className="min-h-[38px] px-3.5 py-2 text-red-700 hover:bg-red-50 text-xs font-medium rounded-lg transition-colors whitespace-nowrap"
                >
                  Remove Sample Records Only ({sampleLeadsCount})
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {onSignOut && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[#0B192C]">
                Account &amp; Private Cloud Sync
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Signed in as{' '}
                <span className="font-medium text-slate-900">
                  {userEmail || 'Verified Account'}
                </span>
                . Your leads and settings are isolated to your account in Cloud
                Firestore.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[38px] px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-medium rounded-lg inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </section>
      )}
    </div>
  );
};
