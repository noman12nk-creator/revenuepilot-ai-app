export enum LeadStage {
  New = 'New',
  Contacted = 'Contacted',
  Quoted = 'Quoted',
  Won = 'Won',
  Lost = 'Lost',
}

export enum NavTab {
  Dashboard = 'dashboard',
  Opportunities = 'opportunities',
  Leads = 'leads',
  FollowUp = 'followup',
  Advisor = 'advisor',
  Pricing = 'pricing',
  Settings = 'settings',
}

export type IndustryType =
  | 'Cleaning Services'
  | 'Home Maintenance'
  | 'Salon & Beauty'
  | 'Repair Services'
  | 'Appointment Services';

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export interface BusinessSettings {
  businessName: string;
  ownerName: string;
  industry: IndustryType;
  country: string;
  currencyCode: string;
  currencySymbol: string;
  language: string;
}

export interface SavedDraft {
  subject?: string;
  message: string;
  language: string;
  channel: string;
  savedAt: string;
}

export type FollowUpStatus = 'pending' | 'draft_ready' | 'contacted' | 'replied' | 'booked' | 'closed';
export type AutomationChannel = 'whatsapp' | 'email';

export interface Lead {
  id: string;
  name: string;
  phone: string;
  email: string;
  service: string;
  stage: LeadStage;
  estimatedValue: number;
  createdAt: string;
  lastContactedAt: string;
  lastServiceDate?: string;
  recurringIntervalDays?: number;
  preferredLanguage: string;
  source: string;
  notes: string;
  lostReason?: string;
  isSample?: boolean;
  lastDraft?: SavedDraft;
  recoveryOutcome?: 'recovered' | 'not_recovered';
  recoveredRevenue?: number;
  recoveryRecordedAt?: string;
  followUpStatus?: FollowUpStatus;
  nextFollowUpAt?: string;
  automationEnabled?: boolean;
  automationPaused?: boolean;
  automationChannel?: AutomationChannel;
  whatsappOptIn?: boolean;
  emailOptIn?: boolean;
  automationLastSentAt?: string;
  automationLastAttemptAt?: string;
  automationLastError?: string;
}

export type OpportunityCategory =
  | 'unanswered_inquiry'
  | 'stalled_quote'
  | 'recurring_gap'
  | 'cooling_followup'
  | 'winback_candidate';

export interface OpportunityItem {
  id: string;
  lead: Lead;
  category: OpportunityCategory;
  categoryLabel: string;
  title: string;
  reason: string;
  daysElapsed: number;
  recoverableRevenue: number;
  urgency: 'High' | 'Medium' | 'Routine';
  suggestedGoal: string;
  aiHook?: string;
  aiTiming?: string;
}

export interface DashboardMetrics {
  totalLeads: number;
  pendingFollowUps: number;
  potentialRevenue: number;
  wonCustomers: number;
  wonRevenue: number;
  conversionRate: number;
  averageDealSize: number;
  recurringGapsCount: number;
  stalledQuotesCount: number;
}

export interface DailyBriefingData {
  headline: string;
  priorityAction: string;
  insights: Array<{
    title: string;
    detail: string;
    impactLabel: string;
  }>;
}

export interface GeneratedFollowUp {
  subject: string;
  message: string;
  englishTranslation: string;
  whyThisWorks: string;
}

export interface AdvisorResponse {
  advisorSummary: string;
  recommendations: Array<{
    category: string;
    title: string;
    mechanism: string;
    expectedImpact: string;
  }>;
}
