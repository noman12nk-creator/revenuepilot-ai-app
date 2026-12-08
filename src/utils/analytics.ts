import {
  BusinessSettings,
  DashboardMetrics,
  Lead,
  LeadStage,
  OpportunityItem,
} from '../types';

export function toLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysBetween(isoDate: string, now: Date = new Date()): number {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return 0;
  const diffMs = now.getTime() - parsed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function formatRelativeDays(isoDate: string): string {
  const days = daysBetween(isoDate);
  if (days === 0) return 'Today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

export function formatCurrency(
  amount: number,
  settings: Pick<BusinessSettings, 'currencyCode' | 'currencySymbol'>
): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: settings.currencyCode || 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${settings.currencySymbol || '$'}${Math.round(amount).toLocaleString()}`;
  }
}

export function detectRevenueOpportunities(leads: Lead[]): OpportunityItem[] {
  const now = new Date();
  const items: OpportunityItem[] = [];

  for (const lead of leads) {
    if (lead.followUpStatus === 'booked' || lead.followUpStatus === 'closed') {
      continue;
    }
    const scheduledDate = lead.nextFollowUpAt?.slice(0, 10);
    if (scheduledDate && scheduledDate > toLocalDateKey(now)) {
      continue;
    }
    const daysSinceContact = daysBetween(lead.lastContactedAt, now);

    // 1. Stalled Quotes (>= 2 days since quote / last contact)
    if (lead.stage === LeadStage.Quoted && daysSinceContact >= 2) {
      items.push({
        id: `opp-quote-${lead.id}`,
        lead,
        category: 'stalled_quote',
        categoryLabel: 'Stalled Quote',
        title: `Follow up on ${lead.service} quote`,
        reason: `Quoted ${daysSinceContact} days ago without confirmation. Fast check-ins within 72 hours recover up to 35% of undecided quotes.`,
        daysElapsed: daysSinceContact,
        recoverableRevenue: lead.estimatedValue,
        urgency: daysSinceContact >= 4 ? 'High' : 'Medium',
        suggestedGoal: 'Warm Quote Follow-Up',
      });
      continue;
    }

    // 2. Unanswered / New Inquiries
    if (lead.stage === LeadStage.New) {
      items.push({
        id: `opp-new-${lead.id}`,
        lead,
        category: 'unanswered_inquiry',
        categoryLabel: 'New Inquiry',
        title: `First response needed for ${lead.service}`,
        reason:
          daysSinceContact === 0
            ? 'Received today—replying promptly secures the booking before competitors quote.'
            : `Inquiry waiting ${daysSinceContact} ${daysSinceContact === 1 ? 'day' : 'days'} for first response.`,
        daysElapsed: daysSinceContact,
        recoverableRevenue: lead.estimatedValue,
        urgency: 'High',
        suggestedGoal: 'Quick New Inquiry Reply',
      });
      continue;
    }

    // 3. Recurring Service Gaps on Won Customers
    if (
      lead.stage === LeadStage.Won &&
      lead.lastServiceDate &&
      lead.recurringIntervalDays &&
      lead.recurringIntervalDays > 0
    ) {
      const daysSinceService = daysBetween(lead.lastServiceDate, now);
      if (daysSinceService > lead.recurringIntervalDays) {
        const overdueDays = daysSinceService - lead.recurringIntervalDays;
        items.push({
          id: `opp-recurring-${lead.id}`,
          lead,
          category: 'recurring_gap',
          categoryLabel: 'Recurring Service Gap',
          title: `Due for ${lead.recurringIntervalDays}-day repeat booking`,
          reason: `Last service was ${daysSinceService} days ago (${overdueDays} days past ${lead.recurringIntervalDays}-day cycle).`,
          daysElapsed: overdueDays,
          recoverableRevenue: lead.estimatedValue,
          urgency: overdueDays >= 10 ? 'High' : 'Medium',
          suggestedGoal: 'Recurring Service Reminder',
        });
        continue;
      }
    }

    // 4. Cooling Contacted Leads (>= 3 days idle)
    if (lead.stage === LeadStage.Contacted && daysSinceContact >= 3) {
      items.push({
        id: `opp-contacted-${lead.id}`,
        lead,
        category: 'cooling_followup',
        categoryLabel: 'Pending Follow-Up',
        title: `Advance ${lead.name} from Contacted to Quoted`,
        reason: `Last spoke ${daysSinceContact} days ago—check in with scheduling options or estimate details.`,
        daysElapsed: daysSinceContact,
        recoverableRevenue: lead.estimatedValue,
        urgency: 'Medium',
        suggestedGoal: 'Warm Quote Follow-Up',
      });
      continue;
    }

    // 5. Win-Back Candidates (Lost >= 20 days ago)
    if (lead.stage === LeadStage.Lost && daysSinceContact >= 20) {
      items.push({
        id: `opp-winback-${lead.id}`,
        lead,
        category: 'winback_candidate',
        categoryLabel: 'Win-Back Opportunity',
        title: `Re-engage past inquiry for ${lead.service}`,
        reason: `Marked lost ${daysSinceContact} days ago${lead.lostReason ? ` (${lead.lostReason})` : ''}. Good timing for a polite availability check.`,
        daysElapsed: daysSinceContact,
        recoverableRevenue: lead.estimatedValue,
        urgency: 'Routine',
        suggestedGoal: 'Polite Win-Back',
      });
    }
  }

  const urgencyRank: Record<OpportunityItem['urgency'], number> = {
    High: 0,
    Medium: 1,
    Routine: 2,
  };

  return items.sort((a, b) => {
    if (urgencyRank[a.urgency] !== urgencyRank[b.urgency]) {
      return urgencyRank[a.urgency] - urgencyRank[b.urgency];
    }
    return b.recoverableRevenue - a.recoverableRevenue;
  });
}

export function computeDashboardMetrics(
  leads: Lead[],
  opportunities: OpportunityItem[]
): DashboardMetrics {
  const totalLeads = leads.length;
  const wonLeads = leads.filter((l) => l.stage === LeadStage.Won);
  const wonCustomers = wonLeads.length;
  const wonRevenue = wonLeads.reduce((sum, l) => sum + l.estimatedValue, 0);

  const openPipelineLeads = leads.filter(
    (l) =>
      (l.stage === LeadStage.New ||
        l.stage === LeadStage.Contacted ||
        l.stage === LeadStage.Quoted) &&
      !['booked', 'closed'].includes(l.followUpStatus || 'pending')
  );
  const openPipelineValue = openPipelineLeads.reduce(
    (sum, l) => sum + l.estimatedValue,
    0
  );

  const recurringGapValue = opportunities
    .filter((o) => o.category === 'recurring_gap')
    .reduce((sum, o) => sum + o.recoverableRevenue, 0);

  const potentialRevenue = openPipelineValue + recurringGapValue;

  const pendingFollowUps = opportunities.filter(
    (o) => o.category !== 'winback_candidate'
  ).length;

  const closedOrActiveCount = Math.max(1, totalLeads);
  const conversionRate =
    totalLeads === 0 ? 0 : Math.round((wonCustomers / closedOrActiveCount) * 100);

  const averageDealSize =
    totalLeads === 0
      ? 0
      : Math.round(
          leads.reduce((sum, l) => sum + l.estimatedValue, 0) / totalLeads
        );

  const recurringGapsCount = opportunities.filter(
    (o) => o.category === 'recurring_gap'
  ).length;
  const stalledQuotesCount = opportunities.filter(
    (o) => o.category === 'stalled_quote'
  ).length;

  return {
    totalLeads,
    pendingFollowUps,
    potentialRevenue,
    wonCustomers,
    wonRevenue,
    conversionRate,
    averageDealSize,
    recurringGapsCount,
    stalledQuotesCount,
  };
}

export interface MonthlyChartPoint {
  label: string;
  wonRevenue: number;
  recoverablePipeline: number;
  inquiries: number;
}

export function buildRevenueSeries(
  leads: Lead[],
  _metrics: DashboardMetrics,
  range: '6m' | '3m' | '30d'
): MonthlyChartPoint[] {
  const now = new Date();

  if (range === '30d') {
    const labels = ['3 Wks Ago', '2 Wks Ago', 'Last Wk', 'Current Wk'];
    const buckets: MonthlyChartPoint[] = labels.map((label) => ({
      label,
      wonRevenue: 0,
      recoverablePipeline: 0,
      inquiries: 0,
    }));

    for (const lead of leads) {
      const refIso =
        (lead.stage === LeadStage.Won && lead.lastServiceDate) ||
        lead.lastContactedAt ||
        lead.createdAt;
      const ageDays = daysBetween(refIso, now);
      if (ageDays > 28) continue;
      const bucketIdx = Math.min(3, Math.max(0, 3 - Math.floor(ageDays / 7)));
      buckets[bucketIdx].inquiries += 1;
      if (lead.stage === LeadStage.Won) {
        buckets[bucketIdx].wonRevenue += lead.estimatedValue;
      } else if (
        (lead.stage === LeadStage.New ||
          lead.stage === LeadStage.Contacted ||
          lead.stage === LeadStage.Quoted) &&
        !['booked', 'closed'].includes(lead.followUpStatus || 'pending')
      ) {
        buckets[bucketIdx].recoverablePipeline += lead.estimatedValue;
      }
    }

    return buckets;
  }

  const monthCount = range === '3m' ? 3 : 6;
  const buckets: Array<MonthlyChartPoint & { year: number; month: number }> = [];

  for (let i = monthCount - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      month: d.getMonth(),
      wonRevenue: 0,
      recoverablePipeline: 0,
      inquiries: 0,
    });
  }

  for (const lead of leads) {
    const refIso =
      (lead.stage === LeadStage.Won && lead.lastServiceDate) ||
      lead.lastContactedAt ||
      lead.createdAt;
    const parsed = new Date(refIso);
    if (Number.isNaN(parsed.getTime())) continue;

    const bucket = buckets.find(
      (b) =>
        b.year === parsed.getFullYear() && b.month === parsed.getMonth()
    );
    if (!bucket) continue;

    bucket.inquiries += 1;
    if (lead.stage === LeadStage.Won) {
      bucket.wonRevenue += lead.estimatedValue;
    } else if (
      (lead.stage === LeadStage.New ||
        lead.stage === LeadStage.Contacted ||
        lead.stage === LeadStage.Quoted) &&
      !['booked', 'closed'].includes(lead.followUpStatus || 'pending')
    ) {
      bucket.recoverablePipeline += lead.estimatedValue;
    }
  }

  return buckets.map(({ label, wonRevenue, recoverablePipeline, inquiries }) => ({
    label,
    wonRevenue,
    recoverablePipeline,
    inquiries,
  }));
}

export function exportLeadsToCsv(leads: Lead[], businessName: string): void {
  const headers = [
    'Name',
    'Service',
    'Stage',
    'Estimated Value',
    'Phone',
    'Email',
    'Preferred Language',
    'Source',
    'Last Contacted',
    'Last Service Date',
    'Recurring Cycle Days',
    'Follow-up Status',
    'Next Follow-up Date',
    'Recovery Outcome',
    'Actual Recovered Revenue',
    'Data Type',
    'Notes',
  ];

  const escapeCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = leads.map((lead) =>
    [
      lead.name,
      lead.service,
      lead.stage,
      lead.estimatedValue,
      lead.phone,
      lead.email,
      lead.preferredLanguage,
      lead.source,
      lead.lastContactedAt.slice(0, 10),
      lead.lastServiceDate ? lead.lastServiceDate.slice(0, 10) : '',
      lead.recurringIntervalDays ?? '',
      lead.followUpStatus ?? 'pending',
      lead.nextFollowUpAt ?? '',
      lead.recoveryOutcome ?? '',
      lead.recoveredRevenue ?? 0,
      lead.isSample ? 'Sample' : 'Custom',
      lead.notes,
    ]
      .map(escapeCell)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  link.href = url;
  link.download = `${slug || 'revenuepilot'}-leads.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
