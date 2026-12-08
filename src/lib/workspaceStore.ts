import {
  DocumentData,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INDUSTRY_OPTIONS } from '../data/samplePresets';
import {
  AutomationChannel,
  BusinessSettings,
  IndustryType,
  Lead,
  LeadStage,
  SavedDraft,
} from '../types';
import { OperationType, db, handleFirestoreError } from './firebase';

const VALID_STAGES = new Set<string>(Object.values(LeadStage));
const VALID_INDUSTRIES = new Set<string>(INDUSTRY_OPTIONS);

function clampString(
  value: unknown,
  maxLength: number,
  fallback = ''
): string {
  const str = typeof value === 'string' ? value.trim() : '';
  const resolved = str.length > 0 ? str : fallback;
  return resolved.slice(0, maxLength);
}

function clampRawText(
  value: unknown,
  maxLength: number,
  fallback = ''
): string {
  const str = typeof value === 'string' ? value : '';
  const resolved = str.length > 0 ? str : fallback;
  return resolved.slice(0, maxLength);
}

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback = 0
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeFirestoreId(rawId: string): string {
  const cleaned = rawId
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);
  return cleaned || `lead-${Date.now()}`;
}

function normalizeIndustry(value: unknown): IndustryType {
  if (typeof value === 'string' && VALID_INDUSTRIES.has(value)) {
    return value as IndustryType;
  }
  return 'Cleaning Services';
}

function normalizeStage(value: unknown): LeadStage {
  if (typeof value === 'string' && VALID_STAGES.has(value)) {
    return value as LeadStage;
  }
  return LeadStage.New;
}

function buildWorkspaceCreatePayload(uid: string, settings: BusinessSettings) {
  return {
    ownerId: sanitizeFirestoreId(uid),
    businessName: clampString(settings.businessName, 120, 'My Service Business'),
    ownerName: clampString(settings.ownerName, 120, 'Owner'),
    industry: normalizeIndustry(settings.industry),
    country: clampString(settings.country, 80, 'United States'),
    currencyCode: clampString(settings.currencyCode, 10, 'USD'),
    currencySymbol: clampRawText(settings.currencySymbol, 10, '$'),
    language: clampString(settings.language, 40, 'English'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildLeadCreatePayload(uid: string, leadId: string, lead: Lead) {
  const safeUid = sanitizeFirestoreId(uid);
  const safeId = sanitizeFirestoreId(leadId);
  const nowIso = new Date().toISOString();
  const hasDraft = Boolean(lead.lastDraft && lead.lastDraft.message.trim());

  return {
    id: safeId,
    ownerId: safeUid,
    workspaceId: safeUid,
    name: clampString(lead.name, 140, 'Valued Customer'),
    phone: clampString(lead.phone, 60, ''),
    email: clampString(lead.email, 160, ''),
    serviceName: clampString(lead.service, 200, 'Service Inquiry'),
    stage: normalizeStage(lead.stage),
    estimatedValue: clampNumber(lead.estimatedValue, 0, 100000000, 0),
    inquiryDate: clampString(lead.createdAt, 40, nowIso),
    lastContactedDate: clampString(lead.lastContactedAt, 40, nowIso),
    lastServiceDate: clampString(lead.lastServiceDate, 40, ''),
    recurringIntervalDays: clampNumber(
      lead.recurringIntervalDays ?? 0,
      0,
      3650,
      0
    ),
    preferredLanguage: clampString(lead.preferredLanguage, 40, 'English'),
    source: clampString(lead.source, 80, 'Website Form'),
    notes: clampString(lead.notes, 2000, ''),
    lostReason: clampString(lead.lostReason, 300, ''),
    isSample: Boolean(lead.isSample),
    recoveryOutcome: lead.recoveryOutcome ?? '',
    recoveredRevenue: clampNumber(lead.recoveredRevenue ?? 0, 0, 100000000, 0),
    recoveryRecordedAt: lead.recoveryRecordedAt ?? '',
    followUpStatus: lead.followUpStatus ?? 'pending',
    nextFollowUpAt: lead.nextFollowUpAt ?? '',
    automationEnabled: Boolean(lead.automationEnabled),
    automationPaused: Boolean(lead.automationPaused),
    automationChannel: lead.automationChannel === 'email' ? 'email' : 'whatsapp',
    whatsappOptIn: Boolean(lead.whatsappOptIn),
    emailOptIn: Boolean(lead.emailOptIn),
    hasDraft,
    draftSubject: hasDraft
      ? clampString(lead.lastDraft?.subject, 300, '')
      : '',
    draftMessage: hasDraft
      ? clampRawText(lead.lastDraft?.message, 4000, '')
      : '',
    draftLanguage: hasDraft
      ? clampString(lead.lastDraft?.language, 40, 'English')
      : '',
    draftChannel: hasDraft
      ? clampString(lead.lastDraft?.channel, 40, 'WhatsApp / SMS')
      : '',
    draftSavedDate: hasDraft
      ? clampString(lead.lastDraft?.savedAt, 40, nowIso)
      : '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function mapDocToSettings(data: DocumentData): BusinessSettings {
  return {
    businessName: clampString(data.businessName, 120, 'My Service Business'),
    ownerName: clampString(data.ownerName, 120, 'Owner'),
    industry: normalizeIndustry(data.industry),
    country: clampString(data.country, 80, 'United States'),
    currencyCode: clampString(data.currencyCode, 10, 'USD'),
    currencySymbol: clampRawText(data.currencySymbol, 10, '$'),
    language: clampString(data.language, 40, 'English'),
  };
}

function mapDocToLead(docId: string, data: DocumentData): Lead {
  const recurring = clampNumber(data.recurringIntervalDays, 0, 3650, 0);
  const lastService = clampString(data.lastServiceDate, 40, '');
  const lostReason = clampString(data.lostReason, 300, '');
  const hasDraft = Boolean(data.hasDraft && data.draftMessage);

  const lastDraft: SavedDraft | undefined = hasDraft
    ? {
        subject: data.draftSubject ? String(data.draftSubject) : undefined,
        message: String(data.draftMessage || ''),
        language: clampString(data.draftLanguage, 40, 'English'),
        channel: clampString(data.draftChannel, 40, 'WhatsApp / SMS'),
        savedAt: clampString(
          data.draftSavedDate,
          40,
          new Date().toISOString()
        ),
      }
    : undefined;

  return {
    id: docId,
    name: clampString(data.name, 140, 'Valued Customer'),
    phone: clampString(data.phone, 60, ''),
    email: clampString(data.email, 160, ''),
    service: clampString(data.serviceName, 200, 'Service Inquiry'),
    stage: normalizeStage(data.stage),
    estimatedValue: clampNumber(data.estimatedValue, 0, 100000000, 0),
    createdAt: clampString(data.inquiryDate, 40, new Date().toISOString()),
    lastContactedAt: clampString(
      data.lastContactedDate,
      40,
      new Date().toISOString()
    ),
    lastServiceDate: lastService || undefined,
    recurringIntervalDays: recurring > 0 ? recurring : undefined,
    preferredLanguage: clampString(data.preferredLanguage, 40, 'English'),
    source: clampString(data.source, 80, 'Website Form'),
    notes: clampString(data.notes, 2000, ''),
    lostReason: lostReason || undefined,
    isSample: Boolean(data.isSample),
    recoveryOutcome: data.recoveryOutcome === 'recovered' || data.recoveryOutcome === 'not_recovered' ? data.recoveryOutcome : undefined,
    recoveredRevenue: clampNumber(data.recoveredRevenue ?? 0, 0, 100000000, 0),
    recoveryRecordedAt: clampString(data.recoveryRecordedAt, 40, '') || undefined,
    followUpStatus: ['pending', 'draft_ready', 'contacted', 'replied', 'booked', 'closed'].includes(String(data.followUpStatus)) ? data.followUpStatus : 'pending',
    nextFollowUpAt: clampString(data.nextFollowUpAt, 40, '') || undefined,
    automationEnabled: Boolean(data.automationEnabled),
    automationPaused: Boolean(data.automationPaused),
    automationChannel: data.automationChannel === 'email' ? 'email' : 'whatsapp',
    whatsappOptIn: Boolean(data.whatsappOptIn),
    emailOptIn: Boolean(data.emailOptIn),
    lastDraft,
  };
}

export async function ensureWorkspaceInitialized(
  uid: string,
  minimalDefaultSettings: BusinessSettings
): Promise<{ createdNewWorkspace: boolean }> {
  const workspacePath = `workspaces/${uid}`;
  const workspaceRef = doc(db, 'workspaces', uid);

  let existsAlready = false;
  try {
    const snap = await getDoc(workspaceRef);
    existsAlready = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }

  // Existing user accounts remain completely untouched
  if (existsAlready) {
    return { createdNewWorkspace: false };
  }

  // New user accounts get only minimal default workspace settings and zero leads
  try {
    await setDoc(
      workspaceRef,
      buildWorkspaceCreatePayload(uid, minimalDefaultSettings)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, workspacePath);
  }

  return { createdNewWorkspace: true };
}

export function subscribeToWorkspace(
  uid: string,
  onSettings: (settings: BusinessSettings) => void,
  onSyncError?: (error: unknown) => void
): () => void {
  const workspacePath = `workspaces/${uid}`;
  const workspaceRef = doc(db, 'workspaces', uid);

  return onSnapshot(
    workspaceRef,
    (snapshot) => {
      if (snapshot.exists()) {
        onSettings(mapDocToSettings(snapshot.data()));
      }
    },
    (error) => {
      onSyncError?.(error);
      handleFirestoreError(error, OperationType.GET, workspacePath);
    }
  );
}

export function subscribeToLeads(
  uid: string,
  onLeads: (leads: Lead[]) => void,
  onSyncError?: (error: unknown) => void
): () => void {
  const leadsPath = `workspaces/${uid}/leads`;
  const leadsQuery = query(
    collection(db, 'workspaces', uid, 'leads'),
    where('ownerId', '==', uid)
  );

  return onSnapshot(
    leadsQuery,
    (snapshot) => {
      const mapped = snapshot.docs.map((docSnap) =>
        mapDocToLead(docSnap.id, docSnap.data())
      );
      mapped.sort((a, b) => {
        const timeA = Date.parse(a.createdAt) || 0;
        const timeB = Date.parse(b.createdAt) || 0;
        if (timeB !== timeA) return timeB - timeA;
        return a.id.localeCompare(b.id);
      });
      onLeads(mapped);
    },
    (error) => {
      onSyncError?.(error);
      handleFirestoreError(error, OperationType.LIST, leadsPath);
    }
  );
}

export async function updateWorkspaceSettingsInCloud(
  uid: string,
  settings: BusinessSettings
): Promise<void> {
  const workspacePath = `workspaces/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid), {
      businessName: clampString(
        settings.businessName,
        120,
        'My Service Business'
      ),
      ownerName: clampString(settings.ownerName, 120, 'Owner'),
      industry: normalizeIndustry(settings.industry),
      country: clampString(settings.country, 80, 'United States'),
      currencyCode: clampString(settings.currencyCode, 10, 'USD'),
      currencySymbol: clampRawText(settings.currencySymbol, 10, '$'),
      language: clampString(settings.language, 40, 'English'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, workspacePath);
  }
}

export async function createLeadInCloud(
  uid: string,
  leadData: Omit<Lead, 'id' | 'createdAt'>
): Promise<Lead> {
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  const newId = sanitizeFirestoreId(`lead-${Date.now()}-${randomSuffix}`);
  const leadPath = `workspaces/${uid}/leads/${newId}`;
  const fullLead: Lead = {
    ...leadData,
    id: newId,
    createdAt: new Date().toISOString(),
  };

  try {
    await setDoc(
      doc(db, 'workspaces', uid, 'leads', newId),
      buildLeadCreatePayload(uid, newId, fullLead)
    );
    return fullLead;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, leadPath);
  }
}

export async function editLeadDetailsInCloud(
  uid: string,
  leadId: string,
  leadData: Omit<Lead, 'id' | 'createdAt'>
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      name: clampString(leadData.name, 140, 'Valued Customer'),
      phone: clampString(leadData.phone, 60, ''),
      email: clampString(leadData.email, 160, ''),
      serviceName: clampString(leadData.service, 200, 'Service Inquiry'),
      stage: normalizeStage(leadData.stage),
      estimatedValue: clampNumber(leadData.estimatedValue, 0, 100000000, 0),
      lastContactedDate: clampString(leadData.lastContactedAt, 40, nowIso),
      lastServiceDate: clampString(leadData.lastServiceDate, 40, ''),
      recurringIntervalDays: clampNumber(
        leadData.recurringIntervalDays ?? 0,
        0,
        3650,
        0
      ),
      preferredLanguage: clampString(
        leadData.preferredLanguage,
        40,
        'English'
      ),
      source: clampString(leadData.source, 80, 'Website Form'),
      notes: clampString(leadData.notes, 2000, ''),
      lostReason: clampString(leadData.lostReason, 300, ''),
      isSample: Boolean(leadData.isSample),
      automationEnabled: Boolean(leadData.automationEnabled),
      automationPaused: Boolean(leadData.automationPaused),
      automationChannel: leadData.automationChannel === 'email' ? 'email' : 'whatsapp',
      whatsappOptIn: Boolean(leadData.whatsappOptIn),
      emailOptIn: Boolean(leadData.emailOptIn),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
  }
}

export async function updateLeadStageInCloud(
  uid: string,
  leadId: string,
  nextStage: LeadStage,
  nextContactedIso: string,
  nextLastServiceIso?: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      stage: normalizeStage(nextStage),
      lastContactedDate: clampString(
        nextContactedIso,
        40,
        new Date().toISOString()
      ),
      lastServiceDate: clampString(nextLastServiceIso, 40, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
  }
}

export async function saveLeadDraftInCloud(
  uid: string,
  leadId: string,
  draft: SavedDraft
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      followUpStatus: 'draft_ready',
      hasDraft: true,
      draftSubject: clampString(draft.subject, 300, ''),
      draftMessage: clampRawText(draft.message, 4000, ''),
      draftLanguage: clampString(draft.language, 40, 'English'),
      draftChannel: clampString(draft.channel, 40, 'WhatsApp / SMS'),
      draftSavedDate: clampString(draft.savedAt, 40, nowIso),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
  }
}

export async function updateLeadFollowUpPlanInCloud(
  uid: string,
  leadId: string,
  status: 'pending' | 'draft_ready' | 'contacted' | 'replied' | 'booked' | 'closed',
  stage: LeadStage,
  nextFollowUpAt: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      followUpStatus: status,
      stage: normalizeStage(stage),
      nextFollowUpAt: clampString(nextFollowUpAt, 40, ''),
      ...(['contacted', 'replied', 'booked'].includes(status)
        ? { lastContactedDate: new Date().toISOString() }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
    throw error;
  }
}

export async function updateLeadAutomationSettingsInCloud(
  uid: string,
  leadId: string,
  settings: {
    enabled: boolean;
    paused: boolean;
    channel: AutomationChannel;
    whatsappOptIn: boolean;
    emailOptIn: boolean;
  }
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      automationEnabled: settings.enabled,
      automationPaused: settings.paused,
      automationChannel: settings.channel,
      whatsappOptIn: settings.whatsappOptIn,
      emailOptIn: settings.emailOptIn,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
    throw error;
  }
}

export async function recordLeadRecoveryOutcomeInCloud(
  uid: string,
  leadId: string,
  outcome: 'recovered' | 'not_recovered',
  recoveredRevenue: number
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;
  try {
    await updateDoc(doc(db, 'workspaces', uid, 'leads', safeId), {
      recoveryOutcome: outcome,
      recoveredRevenue: clampNumber(recoveredRevenue, 0, 100000000, 0),
      recoveryRecordedAt: new Date().toISOString(),
      stage: outcome === 'recovered' ? LeadStage.Won : LeadStage.Lost,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
    throw error;
  }
}

export async function deleteLeadFromCloud(
  uid: string,
  leadId: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(leadId);
  const leadPath = `workspaces/${uid}/leads/${safeId}`;

  try {
    await deleteDoc(doc(db, 'workspaces', uid, 'leads', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, leadPath);
  }
}

export async function clearSampleLeadsInCloud(
  uid: string,
  currentLeads: Lead[]
): Promise<void> {
  const sampleLeads = currentLeads.filter((l) => l.isSample);
  if (sampleLeads.length === 0) return;

  const leadsPath = `workspaces/${uid}/leads`;
  try {
    const batch = writeBatch(db);
    for (const lead of sampleLeads) {
      const safeId = sanitizeFirestoreId(lead.id);
      batch.delete(doc(db, 'workspaces', uid, 'leads', safeId));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, leadsPath);
  }
}
