
import { getValidIdToken } from '../lib/firebase';
import {
  AdvisorResponse,
  BusinessSettings,
  DailyBriefingData,
  DashboardMetrics,
  GeneratedFollowUp,
  Lead,
  LeadStage,
  OpportunityItem,
} from '../types';

const CLIENT_TIMEOUT_MS = 45000;

function fetchRawWithTimeout(
  path: string,
  payload: unknown,
  ms: number
): Promise<{ response: Response; rawBody: string }> {
  const controller = new AbortController();

  return new Promise<{ response: Response; rawBody: string }>((resolve, reject) => {
    const timer = setTimeout(() => {
      controller.abort();
      reject(new Error('TIMEOUT'));
    }, ms);

    (async () => {
      try {
        const idToken = await getValidIdToken();
        const response = await fetch(path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify(payload ?? {}),
          signal: controller.signal,
        });
        const rawBody = await response.text();
        clearTimeout(timer);
        resolve({ response, rawBody });
      } catch (err) {
        clearTimeout(timer);
        if (controller.signal.aborted) {
          reject(new Error('TIMEOUT'));
          return;
        }
        reject(err);
      }
    })();
  });
}

export async function testFirebaseAdminConnection(): Promise<string> {
  const idToken = await getValidIdToken();

  const response = await fetch('/api/ai/firebase-admin-check', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Firebase Admin connection failed');
  }

  return data.message;
}

async function postJson<T>(path: string, payload: unknown): Promise<T> {
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { response, rawBody } = await fetchRawWithTimeout(
        path,
        payload,
        CLIENT_TIMEOUT_MS
      );

      const contentType = response.headers.get('content-type') || '';
      const trimmedBody = rawBody.trim();

      if (!contentType.includes('application/json')) {
        if (!response.ok) {
          throw new Error(
            `AI server returned status ${response.status}. Please try again in a moment.`
          );
        }
        throw new Error(
          'The server is warming up or your session refreshed. Please click the button again.'
        );
      }

      let data: Record<string, unknown>;
      try {
        data = trimmedBody
          ? (JSON.parse(trimmedBody) as Record<string, unknown>)
          : {};
      } catch {
        throw new Error(
          'Received an unreadable response from the AI server. Please try again.'
        );
      }

      if (!response.ok) {
        const serverMsg =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error.trim()
            : `Request failed (${response.status}). Please try again.`;
        throw new Error(serverMsg);
      }

      return data as unknown as T;
    } catch (err: unknown) {
      lastErr = err;

      const msg = err instanceof Error ? err.message : String(err);
      const isNetworkDrop =
        msg === 'Failed to fetch' ||
        msg.includes('NetworkError') ||
        msg.includes('Load failed');

      if (isNetworkDrop && attempt === 0) {
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }

      if (msg === 'TIMEOUT') {
        throw new Error(
          'The AI analysis timed out before finishing. Please try again.'
        );
      }

      if (isNetworkDrop) {
        throw new Error(
          'Could not connect to the RevenuePilot AI backend. Please wait a moment and try again.'
        );
      }

      throw err;
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new Error('Unable to reach AI service. Please try again.');
}

export async function fetchDailyBriefing(params: {
  business: BusinessSettings;
  metrics: DashboardMetrics;
  opportunities: OpportunityItem[];
}): Promise<DailyBriefingData> {
  const topOpportunities = params.opportunities.slice(0, 4).map((o) => ({
    customerName: o.lead.name,
    service: o.lead.service,
    category: o.categoryLabel,
    daysElapsed: o.daysElapsed,
    value: o.recoverableRevenue,
  }));

  const raw = await postJson<Partial<DailyBriefingData>>(
    '/api/ai/daily-briefing',
    {
      business: params.business,
      metrics: params.metrics,
      topOpportunities,
    }
  );

  const headline = typeof raw?.headline === 'string' ? raw.headline.trim() : '';
  const priorityAction =
    typeof raw?.priorityAction === 'string' ? raw.priorityAction.trim() : '';
  const insights = Array.isArray(raw?.insights)
    ? raw.insights
        .map((item) => ({
          title: typeof item?.title === 'string' ? item.title.trim() : '',
          detail: typeof item?.detail === 'string' ? item.detail.trim() : '',
          impactLabel:
            typeof item?.impactLabel === 'string' && item.impactLabel.trim()
              ? item.impactLabel.trim()
              : 'Pipeline impact',
        }))
        .filter((item) => item.title && item.detail)
    : [];

  if (!headline || !priorityAction || insights.length === 0) {
    throw new Error(
      'AI briefing returned an incomplete response. Please click Generate Live AI Briefing again.'
    );
  }

  return {
    headline,
    priorityAction,
    insights,
  };
}

export async function generateFollowUpMessage(params: {
  business: BusinessSettings;
  lead: Lead;
  language: string;
  channel: string;
  goal: string;
  customNote: string;
}): Promise<GeneratedFollowUp> {
  return postJson<GeneratedFollowUp>('/api/ai/followup', params);
}

export async function analyzeOpportunitiesWithAI(params: {
  business: BusinessSettings;
  opportunities: OpportunityItem[];
}): Promise<{
  strategySummary: string;
  recommendations: Array<{
    leadId: string;
    recoveryHook: string;
    bestTiming: string;
  }>;
}> {
  const compact = params.opportunities.slice(0, 8).map((o) => ({
    leadId: o.lead.id,
    name: o.lead.name,
    service: o.lead.service,
    stage: o.lead.stage,
    category: o.categoryLabel,
    daysElapsed: o.daysElapsed,
    recoverableRevenue: o.recoverableRevenue,
    notes: o.lead.notes,
  }));

  return postJson('/api/ai/opportunities', {
    business: params.business,
    opportunities: compact,
  });
}

export async function fetchBusinessAdvisor(params: {
  business: BusinessSettings;
  metrics: DashboardMetrics;
  leads: Lead[];
  question?: string;
}): Promise<AdvisorResponse> {
  const stageCounts: Record<string, number> = {
    [LeadStage.New]: 0,
    [LeadStage.Contacted]: 0,
    [LeadStage.Quoted]: 0,
    [LeadStage.Won]: 0,
    [LeadStage.Lost]: 0,
  };

  for (const lead of params.leads) {
    stageCounts[lead.stage] = (stageCounts[lead.stage] || 0) + 1;
  }

  return postJson<AdvisorResponse>('/api/ai/advisor', {
    business: params.business,
    metrics: params.metrics,
    stageCounts,
    question: params.question,
  });
}

// Schedule a follow-up task through the authenticated backend.
export async function scheduleAutomationTask(params: {
  leadId: string;
  channel: 'email' | 'whatsapp';
  type: 'instant_reply' | 'follow_up';
  scheduledAt: string;
  message: string;
  subject?: string;
}): Promise<{
  success: boolean;
  message: string;
  taskId: string;
}> {
  if (!params.leadId || params.leadId === 'quick-draft') {
    throw new Error('Please select a saved customer lead first.');
  }

  if (!params.message.trim()) {
    throw new Error('Please enter a follow-up message.');
  }

  const scheduledTime = new Date(params.scheduledAt);

  if (
    Number.isNaN(scheduledTime.getTime()) ||
    scheduledTime.getTime() <= Date.now()
  ) {
    throw new Error('Please select a future date and time.');
  }

  return postJson('/api/ai/automation-tasks', {
    ...params,
    scheduledAt: scheduledTime.toISOString(),
    message: params.message.trim(),
    subject: params.subject?.trim() || undefined,
  });
}
