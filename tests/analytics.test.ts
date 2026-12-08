import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDashboardMetrics,
  detectRevenueOpportunities,
} from '../src/utils/analytics';
import { Lead, LeadStage } from '../src/types';

function makeLead(overrides: Partial<Lead> = {}): Lead {
  const now = new Date();
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
  return {
    id: 'lead-1',
    name: 'Alex Customer',
    phone: '+15551234567',
    email: 'alex@example.com',
    service: 'Home cleaning',
    stage: LeadStage.Quoted,
    estimatedValue: 250,
    createdAt: threeDaysAgo,
    lastContactedAt: threeDaysAgo,
    preferredLanguage: 'English',
    source: 'Website',
    notes: '',
    ...overrides,
  };
}

test('detects a stalled quote and uses estimated value only as pipeline value', () => {
  const lead = makeLead();
  const opportunities = detectRevenueOpportunities([lead]);

  assert.equal(opportunities.length, 1);
  assert.equal(opportunities[0].category, 'stalled_quote');
  assert.equal(opportunities[0].recoverableRevenue, 250);
  assert.equal(opportunities[0].lead.id, lead.id);
});

test('does not surface a follow-up scheduled in the future', () => {
  const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const opportunities = detectRevenueOpportunities([
    makeLead({ nextFollowUpAt: tomorrow }),
  ]);

  assert.equal(opportunities.length, 0);
});

test('does not surface booked or closed follow-ups', () => {
  const opportunities = detectRevenueOpportunities([
    makeLead({ followUpStatus: 'booked' }),
    makeLead({ id: 'lead-2', followUpStatus: 'closed' }),
  ]);

  assert.equal(opportunities.length, 0);
});

test('dashboard pipeline metrics do not count lost leads as open pipeline', () => {
  const leads = [
    makeLead(),
    makeLead({ id: 'lead-2', stage: LeadStage.Lost }),
  ];
  const opportunities = detectRevenueOpportunities(leads);
  const metrics = computeDashboardMetrics(leads, opportunities);

  assert.equal(metrics.totalLeads, 2);
  assert.equal(metrics.potentialRevenue, 250);
  assert.equal(metrics.wonCustomers, 0);
});

test('booked follow-ups count as won and closed follow-ups leave open pipeline', () => {
  const leads = [
    makeLead({ stage: LeadStage.Won, followUpStatus: 'booked' }),
    makeLead({ id: 'lead-2', stage: LeadStage.Quoted, followUpStatus: 'closed' }),
    makeLead({ id: 'lead-3', stage: LeadStage.Quoted }),
  ];
  const opportunities = detectRevenueOpportunities(leads);
  const metrics = computeDashboardMetrics(leads, opportunities);

  assert.equal(metrics.potentialRevenue, 250);
  assert.equal(metrics.wonCustomers, 1);
  assert.equal(metrics.wonRevenue, 250);
});
