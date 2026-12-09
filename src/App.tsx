import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { Briefcase } from 'lucide-react';
import { Layout } from './components/Layout';
import { LeadModal } from './components/LeadModal';

const AdvisorView = lazy(() => import('./components/AdvisorView').then((m) => ({ default: m.AdvisorView })));
const AuthView = lazy(() => import('./components/AuthView').then((m) => ({ default: m.AuthView })));
const DashboardView = lazy(() => import('./components/DashboardView').then((m) => ({ default: m.DashboardView })));
const FollowUpView = lazy(() => import('./components/FollowUpView').then((m) => ({ default: m.FollowUpView })));
const LandingPageView = lazy(() => import('./components/LandingPageView').then((m) => ({ default: m.LandingPageView })));
const LeadsView = lazy(() => import('./components/LeadsView').then((m) => ({ default: m.LeadsView })));
const LegalPageView = lazy(() => import('./components/LegalPageView').then((m) => ({ default: m.LegalPageView })));
const OpportunitiesView = lazy(() => import('./components/OpportunitiesView').then((m) => ({ default: m.OpportunitiesView })));
const PricingView = lazy(() => import('./components/PricingView'));
const ContactSupport = lazy(() => import('./components/ContactSupport'));
const SettingsView = lazy(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
import {
  DEFAULT_PRESET,
  IndustryPreset,
  createMinimalWorkspaceSettings,
} from './data/samplePresets';
import {
  auth,
  extractReadableSyncError,
  signOutUser,
} from './lib/firebase';
import { getPublicPageTitle, resolvePublicRoute } from './lib/publicRoutes';
import {
  clearSampleLeadsInCloud,
  createLeadInCloud,
  recordLeadRecoveryOutcomeInCloud,
  deleteLeadFromCloud,
  editLeadDetailsInCloud,
  ensureWorkspaceInitialized,
  saveLeadDraftInCloud,
  subscribeToLeads,
  subscribeToWorkspace,
  updateLeadStageInCloud,
  updateLeadFollowUpPlanInCloud,
  updateLeadAutomationSettingsInCloud,
  updateWorkspaceSettingsInCloud,
} from './lib/workspaceStore';
import {
  analyzeOpportunitiesWithAI,
  fetchDailyBriefing,
} from './services/aiService';
import {
  AutomationChannel,
  BusinessSettings,
  DailyBriefingData,
  Lead,
  LeadStage,
  NavTab,
  SavedDraft,
  FollowUpStatus,
} from './types';
import {
  computeDashboardMetrics,
  detectRevenueOpportunities,
} from './utils/analytics';

export function isPricingPath(
  pathname: string,
  hash = '',
  search = ''
): boolean {
  return resolvePublicRoute(pathname, hash, search) === 'pricing';
}

interface LocationSnapshot {
  pathname: string;
  hash: string;
  search: string;
}

function readWindowLocation(): LocationSnapshot {
  if (typeof window === 'undefined') {
    return { pathname: '/', hash: '', search: '' };
  }
  return {
    pathname: window.location.pathname,
    hash: window.location.hash,
    search: window.location.search,
  };
}

export default function App() {
  // Public URL location state so /pricing opens directly without requiring login
  const [currentLocation, setCurrentLocation] = useState<LocationSnapshot>(() =>
    readWindowLocation()
  );

  // Firebase Authentication & Cloud Readiness State
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [verificationTick, setVerificationTick] = useState(0);
  const [cloudReady, setCloudReady] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>(NavTab.Dashboard);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLocation = () => {
      setCurrentLocation(readWindowLocation());
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
    };
  }, []);

  const activePublicRoute = resolvePublicRoute(
    currentLocation.pathname,
    currentLocation.hash,
    currentLocation.search
  );

  const navigateTo = useCallback((nextPath: string) => {
    if (typeof window !== 'undefined') {
      const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (currentFull !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      setCurrentLocation(readWindowLocation());
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      setCurrentLocation({ pathname: nextPath, hash: '', search: '' });
    }
  }, []);

  // Authenticated user's isolated Cloud Firestore workspace state (never seeded with demo data or shared browser cache)
  const [cloudSettings, setCloudSettings] = useState<BusinessSettings>(() =>
    createMinimalWorkspaceSettings()
  );
  const [cloudLeads, setCloudLeads] = useState<Lead[]>([]);

  // Explicit, temporary in-memory Demo Mode state (strictly separate from account registration/login & Cloud Firestore)
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoSettings, setDemoSettings] = useState<BusinessSettings>(
    DEFAULT_PRESET.settings
  );
  const [demoLeads, setDemoLeads] = useState<Lead[]>([]);

  const isAuthenticatedOrDemo = Boolean(
    (currentUser && currentUser.emailVerified) || isDemoMode
  );

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = getPublicPageTitle(
        activePublicRoute ?? (!isAuthenticatedOrDemo ? 'about' : null)
      );
    }
  }, [activePublicRoute, isAuthenticatedOrDemo]);

  // Lead filter & modal state
  const [stageFilter, setStageFilter] = useState<LeadStage | 'All'>('All');
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);

  // Follow-Up handoff state
  const [followUpLeadId, setFollowUpLeadId] = useState<string | null>(null);
  const [followUpGoal, setFollowUpGoal] = useState<string | undefined>(
    undefined
  );

  // AI Daily Briefing state
  const [briefing, setBriefing] = useState<DailyBriefingData | null>(null);
  const [briefingUpdatedAt, setBriefingUpdatedAt] = useState<string | null>(
    null
  );
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  // AI Opportunity Hooks state
  const [aiHooksMap, setAiHooksMap] = useState<
    Record<string, { recoveryHook: string; bestTiming: string }>
  >({});
  const [aiStrategySummary, setAiStrategySummary] = useState<string | null>(
    null
  );
  const [aiScanLoading, setAiScanLoading] = useState(false);
  const [aiScanError, setAiScanError] = useState<string | null>(null);

  // Subtle status toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const resetTransientAnalysis = useCallback(() => {
    setBriefing(null);
    setBriefingUpdatedAt(null);
    setBriefingError(null);
    setAiHooksMap({});
    setAiStrategySummary(null);
    setAiScanError(null);
    setFollowUpLeadId(null);
    setFollowUpGoal(undefined);
  }, []);

  // Subscribe to Firebase Auth session — isolate state per authenticated UID
  useEffect(() => {
    let previousUid: string | null = null;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      const nextUid = user?.uid || null;
      const uidChanged = nextUid !== previousUid;
      previousUid = nextUid;

      setCurrentUser(user);
      setAuthReady(true);

      if (uidChanged) {
        setCloudReady(false);
        setIsDemoMode(false);
        setCloudSettings(
          createMinimalWorkspaceSettings(
            user
              ? { displayName: user.displayName, email: user.email }
              : undefined
          )
        );
        setCloudLeads([]);
        resetTransientAnalysis();
        setStageFilter('All');
        setActiveTab(NavTab.Dashboard);
      }
    });
    return () => unsubscribe();
  }, [resetTransientAnalysis]);

  const activeUid = currentUser?.uid || null;
  const isVerified = Boolean(currentUser?.emailVerified);

  // Initialize & attach real-time Cloud Firestore listeners only when authenticated & verified
  useEffect(() => {
    if (!authReady || !activeUid || !isVerified) {
      setCloudReady(false);
      return;
    }

    let cancelled = false;
    let unsubWorkspace: (() => void) | null = null;
    let unsubLeads: (() => void) | null = null;

    const bootCloudWorkspace = async () => {
      try {
        const minimalDefaults = createMinimalWorkspaceSettings({
          displayName: auth.currentUser?.displayName,
          email: auth.currentUser?.email,
        });

        await ensureWorkspaceInitialized(activeUid, minimalDefaults);
        if (cancelled) return;

        unsubWorkspace = subscribeToWorkspace(
          activeUid,
          (remoteSettings) => {
            if (!cancelled) {
              setCloudSettings(remoteSettings);
            }
          },
          (syncErr) => {
            if (!cancelled) {
              showToast(extractReadableSyncError(syncErr));
            }
          }
        );

        unsubLeads = subscribeToLeads(
          activeUid,
          (remoteLeads) => {
            if (!cancelled) {
              setCloudLeads(remoteLeads);
              setCloudReady(true);
            }
          },
          (syncErr) => {
            if (!cancelled) {
              setCloudReady(true);
              showToast(extractReadableSyncError(syncErr));
            }
          }
        );
      } catch (err) {
        if (!cancelled) {
          setCloudReady(true);
          showToast(extractReadableSyncError(err));
        }
      }
    };

    void bootCloudWorkspace();

    return () => {
      cancelled = true;
      unsubWorkspace?.();
      unsubLeads?.();
    };
  }, [authReady, activeUid, isVerified, verificationTick, showToast]);

  // Active workspace data: either explicit in-memory Demo Mode OR the user's isolated Cloud Firestore workspace
  const settings = isDemoMode ? demoSettings : cloudSettings;
  const leads = isDemoMode ? demoLeads : cloudLeads;

  // Derived Opportunities & Metrics
  const opportunities = useMemo(() => {
    const base = detectRevenueOpportunities(leads);
    return base.map((item) => {
      const hookInfo = aiHooksMap[item.lead.id];
      if (!hookInfo) return item;
      return {
        ...item,
        aiHook: hookInfo.recoveryHook,
        aiTiming: hookInfo.bestTiming,
      };
    });
  }, [leads, aiHooksMap]);

  const metrics = useMemo(
    () => computeDashboardMetrics(leads, opportunities),
    [leads, opportunities]
  );

  // Explicit Demo Mode controls (in-memory only — never touches Cloud Firestore)
  const handleEnterDemoMode = useCallback(
    (preset: IndustryPreset = DEFAULT_PRESET) => {
      setDemoSettings(preset.settings);
      setDemoLeads(preset.buildLeads());
      resetTransientAnalysis();
      setStageFilter('All');
      setIsDemoMode(true);
      setActiveTab(NavTab.Dashboard);
      showToast(`Previewing ${preset.label} in Demo Mode`);
    },
    [resetTransientAnalysis, showToast]
  );

  const handleExitDemoMode = useCallback(() => {
    setIsDemoMode(false);
    resetTransientAnalysis();
    setStageFilter('All');
    setActiveTab(NavTab.Dashboard);
    showToast('Exited Demo Mode');
  }, [resetTransientAnalysis, showToast]);

  // Handlers
  const handleSignOut = async () => {
    setIsDemoMode(false);
    try {
      await signOutUser();
    } catch {
      showToast('Could not complete sign out. Please try again.');
    }
  };

  const handleOpenAddLead = () => {
    setEditingLead(null);
    setIsLeadModalOpen(true);
  };

  const handleOpenEditLead = (lead: Lead) => {
    setEditingLead(lead);
    setIsLeadModalOpen(true);
  };

  const handleSaveLead = (
    leadData: Omit<Lead, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (isDemoMode) {
      if (existingId) {
        setDemoLeads((prev) =>
          prev.map((item) =>
            item.id === existingId
              ? { ...item, ...leadData, id: existingId }
              : item
          )
        );
        showToast(`Updated ${leadData.name} in Demo Mode`);
      } else {
        const demoLead: Lead = {
          ...leadData,
          id: `demo-lead-${Date.now()}`,
          createdAt: new Date().toISOString(),
        };
        setDemoLeads((prev) => [demoLead, ...prev]);
        showToast(`Added ${leadData.name} in Demo Mode`);
      }
      return;
    }

    if (!activeUid) return;

    if (existingId) {
      setCloudLeads((prev) =>
        prev.map((item) =>
          item.id === existingId
            ? { ...item, ...leadData, id: existingId }
            : item
        )
      );
      void editLeadDetailsInCloud(activeUid, existingId, leadData)
        .then(() => showToast(`Updated ${leadData.name}`))
        .catch((err) => showToast(extractReadableSyncError(err)));
    } else {
      void createLeadInCloud(activeUid, leadData)
        .then(() => showToast(`Added ${leadData.name} to pipeline`))
        .catch((err) => showToast(extractReadableSyncError(err)));
    }
  };

  const handleUpdateLeadStage = (leadId: string, newStage: LeadStage) => {
    const target = leads.find((l) => l.id === leadId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const nextServiceDate =
      newStage === LeadStage.Won && !target.lastServiceDate
        ? nowIso
        : target.lastServiceDate;

    if (isDemoMode) {
      setDemoLeads((prev) =>
        prev.map((lead) =>
          lead.id === leadId
            ? {
                ...lead,
                stage: newStage,
                lastContactedAt: nowIso,
                lastServiceDate: nextServiceDate,
              }
            : lead
        )
      );
      showToast(`Stage updated to ${newStage} (Demo Mode)`);
      return;
    }

    if (!activeUid) return;

    setCloudLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              stage: newStage,
              lastContactedAt: nowIso,
              lastServiceDate: nextServiceDate,
            }
          : lead
      )
    );

    void updateLeadStageInCloud(
      activeUid,
      leadId,
      newStage,
      nowIso,
      nextServiceDate
    )
      .then(() => showToast(`Stage updated to ${newStage}`))
      .catch((err) => showToast(extractReadableSyncError(err)));
  };

  const handleDeleteLead = (leadId: string) => {
    const target = leads.find((l) => l.id === leadId);

    if (isDemoMode) {
      setDemoLeads((prev) => prev.filter((l) => l.id !== leadId));
      if (target) {
        showToast(`Removed ${target.name} from Demo Mode`);
      }
      return;
    }

    if (!activeUid) return;
    setCloudLeads((prev) => prev.filter((l) => l.id !== leadId));

    void deleteLeadFromCloud(activeUid, leadId)
      .then(() => {
        if (target) {
          showToast(`Removed ${target.name}`);
        }
      })
      .catch((err) => showToast(extractReadableSyncError(err)));
  };

  const handleMarkOpportunityContacted = (leadId: string) => {
    const target = leads.find((l) => l.id === leadId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const nextStage =
      target.stage === LeadStage.New ? LeadStage.Contacted : target.stage;
    const nextServiceDate =
      target.stage === LeadStage.Won ? nowIso : target.lastServiceDate;

    if (isDemoMode) {
      setDemoLeads((prev) =>
        prev.map((lead) =>
          lead.id === leadId
            ? {
                ...lead,
                stage: nextStage,
                lastContactedAt: nowIso,
                lastServiceDate: nextServiceDate,
              }
            : lead
        )
      );
      showToast('Logged customer follow-up (Demo Mode)');
      return;
    }

    if (!activeUid) return;

    setCloudLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? {
              ...lead,
              stage: nextStage,
              lastContactedAt: nowIso,
              lastServiceDate: nextServiceDate,
            }
          : lead
      )
    );

    void updateLeadStageInCloud(
      activeUid,
      leadId,
      nextStage,
      nowIso,
      nextServiceDate
    )
      .then(() => showToast('Logged customer follow-up'))
      .catch((err) => showToast(extractReadableSyncError(err)));
  };


  const handleRecordRecoveryOutcome = (
    leadId: string,
    outcome: 'recovered' | 'not_recovered',
    recoveredRevenue = 0
  ) => {
    const target = leads.find((lead) => lead.id === leadId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const nextStage = outcome === 'recovered' ? LeadStage.Won : LeadStage.Lost;
    const update = {
      stage: nextStage,
      recoveryOutcome: outcome,
      recoveredRevenue: outcome === 'recovered' ? Math.max(0, recoveredRevenue) : 0,
      recoveryRecordedAt: nowIso,
    };
    if (isDemoMode) {
      setDemoLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
      showToast(outcome === 'recovered' ? 'Recovery recorded in Demo Mode' : 'Marked as not recovered in Demo Mode');
      return;
    }
    if (!activeUid) return;
    setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
    void recordLeadRecoveryOutcomeInCloud(activeUid, leadId, outcome, update.recoveredRevenue)
      .then(() => showToast(outcome === 'recovered' ? 'Recovered revenue recorded' : 'Opportunity marked not recovered'))
      .catch((err) => {
        setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? {
          ...lead,
          stage: target.stage,
          recoveryOutcome: target.recoveryOutcome,
          recoveredRevenue: target.recoveredRevenue,
          recoveryRecordedAt: target.recoveryRecordedAt,
        } : lead));
        showToast(extractReadableSyncError(err));
      });
  };

  const handleUpdateFollowUpPlan = (
    leadId: string,
    status: FollowUpStatus,
    nextFollowUpAt: string
  ) => {
    const target = leads.find((lead) => lead.id === leadId);
    if (!target) return;
    const contactedAt = ['contacted', 'replied', 'booked'].includes(status)
      ? new Date().toISOString()
      : undefined;
    const nextStage = status === 'booked' ? LeadStage.Won : target.stage;
    const update = {
      stage: nextStage,
      followUpStatus: status,
      nextFollowUpAt: nextFollowUpAt || undefined,
      ...(contactedAt ? { lastContactedAt: contactedAt } : {}),
    };
    if (isDemoMode) {
      setDemoLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
      showToast('Follow-up plan updated in Demo Mode');
      return;
    }
    if (!activeUid) return;
    setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
    void updateLeadFollowUpPlanInCloud(activeUid, leadId, status, nextStage, nextFollowUpAt)
      .then(() => showToast('Follow-up plan saved'))
      .catch((err) => {
        setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? {
          ...lead,
          stage: target.stage,
          followUpStatus: target.followUpStatus,
          nextFollowUpAt: target.nextFollowUpAt,
          lastContactedAt: target.lastContactedAt,
        } : lead));
        showToast(extractReadableSyncError(err));
      });
  };

  const handleUpdateAutomationSettings = (
    leadId: string,
    settings: {
      enabled: boolean;
      paused: boolean;
      channel: AutomationChannel;
      whatsappOptIn: boolean;
      emailOptIn: boolean;
    }
  ) => {
    const target = leads.find((lead) => lead.id === leadId);
    if (!target) return;
    const update = {
      automationEnabled: settings.enabled,
      automationPaused: settings.paused,
      automationChannel: settings.channel,
      whatsappOptIn: settings.whatsappOptIn,
      emailOptIn: settings.emailOptIn,
    };
    if (isDemoMode) {
      setDemoLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
      showToast("Automation preferences saved in Demo Mode");
      return;
    }
    if (!activeUid) return;
    setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? { ...lead, ...update } : lead));
    void updateLeadAutomationSettingsInCloud(activeUid, leadId, settings)
      .then(() => showToast("Automation settings saved"))
      .catch((err) => {
        setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? {
          ...lead,
          automationEnabled: target.automationEnabled,
          automationPaused: target.automationPaused,
          automationChannel: target.automationChannel,
          whatsappOptIn: target.whatsappOptIn,
          emailOptIn: target.emailOptIn,
        } : lead));
        showToast(extractReadableSyncError(err));
      });
  };

  const handleDraftFollowUp = (lead: Lead, suggestedGoal?: string) => {
    setFollowUpLeadId(lead.id);
    setFollowUpGoal(suggestedGoal);
    setActiveTab(NavTab.FollowUp);
  };

  const handleSaveDraft = (leadId: string, draft: SavedDraft) => {
    const target = leads.find((lead) => lead.id === leadId);
    if (!target) return;

    if (isDemoMode) {
      setDemoLeads((prev) =>
        prev.map((lead) =>
          lead.id === leadId
            ? { ...lead, lastDraft: draft, followUpStatus: 'draft_ready' }
            : lead
        )
      );
      showToast('Draft saved in Demo Mode — not marked as sent');
      return;
    }

    if (!activeUid) return;
    setCloudLeads((prev) =>
      prev.map((lead) =>
        lead.id === leadId
          ? { ...lead, lastDraft: draft, followUpStatus: 'draft_ready' }
          : lead
      )
    );

    void saveLeadDraftInCloud(activeUid, leadId, draft)
      .then(() => showToast('Draft synced — mark contacted only after sending'))
      .catch((err) => {
        setCloudLeads((prev) => prev.map((lead) => lead.id === leadId ? {
          ...lead,
          lastDraft: target.lastDraft,
          followUpStatus: target.followUpStatus,
        } : lead));
        showToast(extractReadableSyncError(err));
      });
  };

  const handleRefreshBriefing = async () => {
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const data = await fetchDailyBriefing({
        business: settings,
        metrics,
        opportunities,
      });
      setBriefing(data);
      setBriefingUpdatedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      showToast('Live AI briefing generated');
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Could not generate Live AI Briefing right now. Please try again.';
      setBriefingError(message);
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleRunAiOpportunityScan = async () => {
    setAiScanLoading(true);
    setAiScanError(null);
    try {
      const res = await analyzeOpportunitiesWithAI({
        business: settings,
        opportunities,
      });
      setAiStrategySummary(res.strategySummary);
      const nextMap: Record<string, { recoveryHook: string; bestTiming: string }> =
        {};
      for (const rec of res.recommendations || []) {
        nextMap[rec.leadId] = {
          recoveryHook: rec.recoveryHook,
          bestTiming: rec.bestTiming,
        };
      }
      setAiHooksMap(nextMap);
    } catch (err) {
      setAiScanError(
        err instanceof Error
          ? err.message
          : 'Could not complete AI opportunity analysis.'
      );
    } finally {
      setAiScanLoading(false);
    }
  };

  const handleSaveSettings = (updated: BusinessSettings) => {
    if (isDemoMode) {
      setDemoSettings(updated);
      setBriefing(null);
      setBriefingUpdatedAt(null);
      setBriefingError(null);
      showToast('Updated settings in Demo Mode');
      return;
    }

    if (!activeUid) return;
    setCloudSettings(updated);
    setBriefing(null);
    setBriefingUpdatedAt(null);
    setBriefingError(null);

    void updateWorkspaceSettingsInCloud(activeUid, updated)
      .then(() => showToast('Workspace settings synced to cloud'))
      .catch((err) => showToast(extractReadableSyncError(err)));
  };

  const handleLoadIndustryPreset = (preset: IndustryPreset) => {
    handleEnterDemoMode(preset);
  };

  const handleClearSampleData = () => {
    if (isDemoMode || !activeUid) return;
    const previousLeads = cloudLeads;
    setCloudLeads((prev) => prev.filter((l) => !l.isSample));

    void clearSampleLeadsInCloud(activeUid, previousLeads)
      .then(() => showToast('Cleared sample customer records'))
      .catch((err) => showToast(extractReadableSyncError(err)));
  };

  const handleResetDefaultDemo = () => {
    handleEnterDemoMode(DEFAULT_PRESET);
  };

  useEffect(() => {
    if (
      (activePublicRoute === 'login' || activePublicRoute === 'signup') &&
      isAuthenticatedOrDemo
    ) {
      navigateTo('/');
    }
  }, [activePublicRoute, isAuthenticatedOrDemo, navigateTo]);

  const landingPageElement = (
    <LandingPageView
      userEmail={currentUser?.email}
      userId={currentUser?.uid}
      isAuthenticated={isAuthenticatedOrDemo}
      onGetStarted={() => navigateTo(isAuthenticatedOrDemo ? '/' : '/signup')}
      onSignIn={() => navigateTo(isAuthenticatedOrDemo ? '/' : '/login')}
      onEnterFullDemo={() => {
        handleEnterDemoMode(DEFAULT_PRESET);
        navigateTo('/');
      }}
      onNavigate={navigateTo}
    />
  );

  if (activePublicRoute === 'about') {
    return <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>{landingPageElement}</Suspense>;
  }

  if (activePublicRoute === 'contact-support') {
    return <Suspense fallback={<div className="p-8 text-center">Loading support...</div>}><ContactSupport /></Suspense>;
  }

  if (activePublicRoute === 'pricing') {
    return (
      <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>
        <PricingView
          userEmail={currentUser?.email}
          userId={currentUser?.uid}
          isAuthenticated={isAuthenticatedOrDemo}
          onNavigateHome={() => navigateTo('/')}
          onEnterDemoMode={() => {
            handleEnterDemoMode(DEFAULT_PRESET);
            navigateTo('/');
          }}
        />
      </Suspense>
    );
  }

  if (
    activePublicRoute === 'terms' ||
    activePublicRoute === 'privacy' ||
    activePublicRoute === 'refund'
  ) {
    return (
      <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>
        <LegalPageView
          page={activePublicRoute}
          isAuthenticated={isAuthenticatedOrDemo}
          onNavigate={navigateTo}
        />
      </Suspense>
    );
  }

  if (
    (activePublicRoute === 'login' || activePublicRoute === 'signup') &&
    !isAuthenticatedOrDemo
  ) {
    return (
      <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>
        <AuthView
          initialMode={activePublicRoute === 'signup' ? 'signup' : 'signin'}
          unverifiedUser={currentUser}
          onVerificationConfirmed={() => {
            setCurrentUser(auth.currentUser);
            setVerificationTick((prev) => prev + 1);
          }}
          onEnterDemoMode={() => {
            handleEnterDemoMode(DEFAULT_PRESET);
            navigateTo('/');
          }}
        />
      </Suspense>
    );
  }

  // Public Homepage: unauthenticated visitors see the landing page immediately without login
  if (!isDemoMode && !currentUser) {
    return <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>{landingPageElement}</Suspense>;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-4">
        <span className="w-10 h-10 rounded-xl bg-[#0B192C] text-emerald-400 flex items-center justify-center">
          <Briefcase className="w-5 h-5" />
        </span>
        <p className="text-sm font-medium text-slate-600">
          Connecting to RevenuePilot AI...
        </p>
      </div>
    );
  }

  if (!isDemoMode && (!currentUser || !currentUser.emailVerified)) {
    return (
      <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>
        <AuthView
          unverifiedUser={currentUser}
          onVerificationConfirmed={() => {
            setCurrentUser(auth.currentUser);
            setVerificationTick((prev) => prev + 1);
          }}
          onEnterDemoMode={() => handleEnterDemoMode(DEFAULT_PRESET)}
        />
      </Suspense>
    );
  }

  if (!isDemoMode && !cloudReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 px-4">
        <span className="w-10 h-10 rounded-xl bg-[#0B192C] text-emerald-400 flex items-center justify-center">
          <Briefcase className="w-5 h-5" />
        </span>
        <p className="text-sm font-medium text-slate-600">
          Syncing your private Cloud Firestore workspace...
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="min-h-[240px] flex items-center justify-center text-sm text-slate-500">Loading RevenuePilot...</div>}>
      <>
      <Layout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onAddLead={handleOpenAddLead}
        opportunitiesCount={opportunities.length}
        leadsCount={leads.length}
        settings={settings}
        userEmail={currentUser?.email}
        onSignOut={currentUser ? handleSignOut : undefined}
        isDemoMode={isDemoMode}
        onExitDemoMode={handleExitDemoMode}
        onNavigatePublic={navigateTo}
      >
        {activeTab === NavTab.Dashboard && (
          <DashboardView
            settings={settings}
            leads={leads}
            opportunities={opportunities}
            metrics={metrics}
            briefing={briefing}
            briefingUpdatedAt={briefingUpdatedAt}
            briefingLoading={briefingLoading}
            briefingError={briefingError}
            onRefreshBriefing={handleRefreshBriefing}
            onNavigate={setActiveTab}
            onFilterLeadsByStage={setStageFilter}
            onDraftFollowUp={handleDraftFollowUp}
            onAddLead={handleOpenAddLead}
            isDemoMode={isDemoMode}
            onEnterDemoMode={() => handleEnterDemoMode(DEFAULT_PRESET)}
          />
        )}

        {activeTab === NavTab.Opportunities && (
          <OpportunitiesView
            settings={settings}
            leads={leads}
            opportunities={opportunities}
            onRecordRecoveryOutcome={handleRecordRecoveryOutcome}
            aiStrategySummary={aiStrategySummary}
            aiScanLoading={aiScanLoading}
            aiScanError={aiScanError}
            onRunAiScan={handleRunAiOpportunityScan}
            onDraftFollowUp={handleDraftFollowUp}
            onMarkContacted={handleMarkOpportunityContacted}
          />
        )}

        {activeTab === NavTab.Leads && (
          <LeadsView
            settings={settings}
            leads={leads}
            selectedStageFilter={stageFilter}
            onChangeStageFilter={setStageFilter}
            onAddLead={handleOpenAddLead}
            onEditLead={handleOpenEditLead}
            onUpdateLeadStage={handleUpdateLeadStage}
            onDeleteLead={handleDeleteLead}
            onDraftFollowUp={(lead) => handleDraftFollowUp(lead)}
          />
        )}

        {activeTab === NavTab.FollowUp && (
          <FollowUpView
            settings={settings}
            leads={leads}
            initialLeadId={followUpLeadId}
            initialGoal={followUpGoal}
            onSaveDraft={handleSaveDraft}
            onUpdateFollowUpPlan={handleUpdateFollowUpPlan}
            onUpdateAutomationSettings={handleUpdateAutomationSettings}
            onRecordRecoveryOutcome={handleRecordRecoveryOutcome}
            onAddLead={handleOpenAddLead}
          />
        )}

        {activeTab === NavTab.Advisor && (
          <AdvisorView settings={settings} metrics={metrics} leads={leads} />
        )}

        {activeTab === NavTab.Settings && (
          <SettingsView
            settings={settings}
            leads={leads}
            userEmail={currentUser?.email}
            isDemoMode={isDemoMode}
            onExitDemoMode={handleExitDemoMode}
            onSaveSettings={handleSaveSettings}
            onLoadIndustryPreset={handleLoadIndustryPreset}
            onClearSampleData={handleClearSampleData}
            onResetDefaultDemo={handleResetDefaultDemo}
            onSignOut={currentUser ? handleSignOut : undefined}
          />
        )}
      </Layout>

      <LeadModal
        isOpen={isLeadModalOpen}
        editingLead={editingLead}
        settings={settings}
        onClose={() => setIsLeadModalOpen(false)}
        onSave={handleSaveLead}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 lg:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-lg bg-[#0B192C] text-white text-xs font-medium shadow-lg transition-opacity duration-150"
        >
          {toastMessage}
        </div>
      )}
      </>
    </Suspense>
  );
}
