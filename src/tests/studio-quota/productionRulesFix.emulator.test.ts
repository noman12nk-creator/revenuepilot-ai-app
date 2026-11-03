import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';
import { createEmulatorUnsecuredJwt } from './quotaHarness';

const PROJECT_ID = 'demo-studio-quota-test';
const EMULATOR_HOST = '127.0.0.1';
const EMULATOR_PORT = 8088;
const REST_BASE_URL = `http://${EMULATOR_HOST}:${EMULATOR_PORT}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const REST_RESOURCE_PREFIX = `projects/${PROJECT_ID}/databases/(default)/documents`;

const clientServerTimestamp = () =>
  firebase.firestore.FieldValue.serverTimestamp();
const ClientTimestamp = firebase.firestore.Timestamp;

function sha256File(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function buildWorkspacePayload(
  uid: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    ownerId: uid,
    businessName: 'Apex Plumbing Services',
    ownerName: 'Jordan Owner',
    industry: 'Plumbing',
    country: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    language: 'English',
    businessSummary: 'Emergency residential and commercial plumbing.\nLicensed & insured.',
    bookingUrl: 'https://cal.example.com/apex-plumbing',
    timezone: 'America/New_York',
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

function buildLeadPayload(
  uid: string,
  leadId: string,
  overrides: Record<string, unknown> = {}
) {
  const nowIso = '2026-06-15T12:00:00.000Z';
  return {
    id: leadId,
    ownerId: uid,
    workspaceId: uid,
    name: 'Taylor Customer',
    companyName: 'Taylor Properties LLC',
    phone: '+15551234567',
    email: 'taylor@example.com',
    serviceName: 'Water Heater Replacement',
    stage: 'New',
    estimatedValue: 1500,
    inquiryDate: nowIso,
    lastContactedDate: nowIso,
    lastServiceDate: '',
    recurringIntervalDays: 365,
    preferredLanguage: 'English',
    source: 'Website Form',
    notes: 'Requested same-week quote.',
    lostReason: '',
    customFields: {},
    doNotContact: false,
    smsOptIn: true,
    isSample: false,
    hasDraft: false,
    draftSubject: '',
    draftMessage: '',
    draftLanguage: '',
    draftChannel: '',
    draftSavedDate: '',
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

function buildAutopilotConfigPayload(
  uid: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    ownerId: uid,
    workspaceId: uid,
    enabled: true,
    mode: 'manual_approval',
    emailEnabled: true,
    smsEnabled: false,
    whatsappEnabled: false,
    autoQualifyNewLeads: true,
    autoReplyInbound: false,
    businessHoursStart: 9,
    businessHoursEnd: 17,
    businessDays: [1, 2, 3, 4, 5],
    timezone: 'America/New_York',
    initialDelayMinutes: 15,
    followupDelayHours: 24,
    winbackDelayDays: 30,
    maxFollowUpsPerLead: 3,
    maxDailyMessages: 50,
    requireExplicitConsent: true,
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

function buildFollowUpJobPayload(
  uid: string,
  jobId: string,
  leadId: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    id: jobId,
    ownerId: uid,
    workspaceId: uid,
    leadId,
    leadName: 'Taylor Customer',
    channel: 'email',
    stepNumber: 1,
    reason: 'Initial quote follow-up',
    status: 'scheduled',
    scheduledFor: '2026-06-16T14:00:00.000Z',
    idempotencyKey: `idem-${jobId}`,
    lockedBy: '',
    lockedUntil: '',
    attempts: 0,
    maxAttempts: 3,
    lastError: '',
    draftSubject: 'Checking in on your Water Heater quote',
    draftMessage: 'Hi Taylor, wanted to follow up on your quote.',
    language: 'English',
    isSimulated: false,
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

function buildAppointmentPayload(
  uid: string,
  apptId: string,
  leadId: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    id: apptId,
    ownerId: uid,
    workspaceId: uid,
    leadId,
    leadName: 'Taylor Customer',
    serviceName: 'Water Heater Replacement',
    scheduledStart: '2026-06-18T15:00:00.000Z',
    scheduledEnd: '2026-06-18T17:00:00.000Z',
    timezone: 'America/New_York',
    status: 'scheduled',
    source: 'manual',
    notes: 'Gate code 1234',
    bookingUrl: 'https://cal.example.com/apex-plumbing',
    estimatedValue: 1500,
    isSimulated: false,
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

function buildMessagePayload(
  uid: string,
  msgId: string,
  leadId: string,
  overrides: Record<string, unknown> = {}
) {
  return {
    id: msgId,
    ownerId: uid,
    workspaceId: uid,
    leadId,
    leadName: 'Taylor Customer',
    jobId: '',
    direction: 'outbound',
    channel: 'email',
    provider: 'resend',
    providerMessageId: 're_msg_123456',
    toAddress: 'taylor@example.com',
    fromAddress: 'noreply@apexplumbing.example.com',
    subject: 'Your quote from Apex Plumbing',
    body: 'Hello Taylor, here is your estimate.',
    status: 'sent',
    errorCode: '',
    errorMessage: '',
    idempotencyKey: `idem-msg-${msgId}`,
    isSimulated: false,
    sentAt: '2026-06-15T12:05:00.000Z',
    deliveredAt: '',
    repliedAt: '',
    createdAt: clientServerTimestamp(),
    updatedAt: clientServerTimestamp(),
    ...overrides,
  };
}

async function rawRestCommit(
  idToken: string,
  writes: Array<Record<string, unknown>>
): Promise<{ status: number; bodyText: string }> {
  const res = await fetch(`${REST_BASE_URL}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ writes }),
  });
  const bodyText = await res.text();
  return { status: res.status, bodyText };
}

describe('RevenuePilot Production firestore.rules Regression Suite (Bug 1 & Bug 2)', () => {
  const prodRulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const backupRulesPath = path.resolve(
    process.cwd(),
    'firestore.rules.original.bak'
  );

  let testEnv: RulesTestEnvironment;

  before(async () => {
    process.env.FIRESTORE_EMULATOR_HOST = `${EMULATOR_HOST}:${EMULATOR_PORT}`;
    const prodRulesContent = fs.readFileSync(prodRulesPath, 'utf8');

    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host: EMULATOR_HOST,
        port: EMULATOR_PORT,
        rules: prodRulesContent,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  after(async () => {
    await testEnv?.cleanup();
  });

  it('1. verifies byte-for-byte backup integrity and confirms production firestore.rules contains zero Mini-App Studio additions', () => {
    assert.equal(fs.existsSync(backupRulesPath), true);
    assert.equal(
      sha256File(backupRulesPath),
      'bc1d4f15ebcb32317b90f6de7570c9c8b2f4eb9817bd0673e46941f70f68afa2'
    );

    const updatedContent = fs.readFileSync(prodRulesPath, 'utf8');
    assert.equal(updatedContent.includes('math.isNaN'), false);
    assert.equal(updatedContent.includes('math.isInfinite'), false);
    assert.equal(updatedContent.includes('studioAiQuotas'), false);
    assert.equal(updatedContent.includes('miniApps'), false);
  });

  it('2. Bug 1: accepts valid integers and finite floats at exact min/max bounds acrossClient SDK and HTTP v1 REST', async () => {
    const uid = 'owner_num_valid';
    const ownerDb = testEnv
      .authenticatedContext(uid, {
        email: 'owner@example.com',
        email_verified: true,
      })
      .firestore();

    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).set(buildWorkspacePayload(uid))
    );

    // Min integer bounds (0, 0, aiScore: 0, followUpCount: 0, customField: -1e12)
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_min_int`).set(
        buildLeadPayload(uid, 'lead_min_int', {
          estimatedValue: 0,
          recurringIntervalDays: 0,
          aiScore: 0,
          followUpCount: 0,
          customFields: { min_bound: -1_000_000_000_000 },
        })
      )
    );

    // Max integer bounds (100000000, 3650, aiScore: 100, followUpCount: 100, customField: +1e12)
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_max_int`).set(
        buildLeadPayload(uid, 'lead_max_int', {
          estimatedValue: 100_000_000,
          recurringIntervalDays: 3650,
          aiScore: 100,
          followUpCount: 100,
          customFields: { max_bound: 1_000_000_000_000 },
        })
      )
    );

    // Finite floats via Client SDK
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_floats`).set(
        buildLeadPayload(uid, 'lead_floats', {
          estimatedValue: 1499.95,
          recurringIntervalDays: 30.5,
          aiScore: 88.25,
          followUpCount: 2.5,
          customFields: {
            discount_pct: 12.75,
            delta_val: -450.125,
          },
        })
      )
    );

    // Explicit HTTP v1 REST integerValue & doubleValue commits
    const jwt = createEmulatorUnsecuredJwt(PROJECT_ID, uid, {
      email: 'owner@example.com',
      email_verified: true,
    });

    const buildRestLeadWrite = (
      docId: string,
      estField: Record<string, unknown>,
      recField: Record<string, unknown>
    ) => ({
      update: {
        name: `${REST_RESOURCE_PREFIX}/workspaces/${uid}/leads/${docId}`,
        fields: {
          id: { stringValue: docId },
          ownerId: { stringValue: uid },
          workspaceId: { stringValue: uid },
          name: { stringValue: 'Taylor REST' },
          companyName: { stringValue: 'Taylor LLC' },
          phone: { stringValue: '+15551234567' },
          email: { stringValue: 'taylor@example.com' },
          serviceName: { stringValue: 'Plumbing' },
          stage: { stringValue: 'New' },
          estimatedValue: estField,
          inquiryDate: { stringValue: '2026-06-15T12:00:00.000Z' },
          lastContactedDate: { stringValue: '2026-06-15T12:00:00.000Z' },
          lastServiceDate: { stringValue: '' },
          recurringIntervalDays: recField,
          preferredLanguage: { stringValue: 'English' },
          source: { stringValue: 'Website Form' },
          notes: { stringValue: '' },
          lostReason: { stringValue: '' },
          customFields: {
            mapValue: {
              fields: {
                rest_int: { integerValue: '42' },
                rest_flt: { doubleValue: 99.95 },
              },
            },
          },
          doNotContact: { booleanValue: false },
          smsOptIn: { booleanValue: true },
          isSample: { booleanValue: false },
          hasDraft: { booleanValue: false },
          draftSubject: { stringValue: '' },
          draftMessage: { stringValue: '' },
          draftLanguage: { stringValue: '' },
          draftChannel: { stringValue: '' },
          draftSavedDate: { stringValue: '' },
        },
      },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
      currentDocument: { exists: false },
    });

    const restIntRes = await rawRestCommit(jwt, [
      buildRestLeadWrite(
        'lead_rest_int',
        { integerValue: '2500' },
        { integerValue: '90' }
      ),
    ]);
    assert.equal(restIntRes.status, 200, restIntRes.bodyText);

    const restFloatRes = await rawRestCommit(jwt, [
      buildRestLeadWrite(
        'lead_rest_float',
        { doubleValue: 2500.75 },
        { doubleValue: 90.5 }
      ),
    ]);
    assert.equal(restFloatRes.status, 200, restFloatRes.bodyText);
  });

  it('3. Bug 1: rejects NaN, +Infinity, -Infinity, out-of-range values, strings, booleans, null, lists, and maps on numeric fields', async () => {
    const uid = 'owner_num_invalid';
    const ownerDb = testEnv
      .authenticatedContext(uid, {
        email: 'owner@example.com',
        email_verified: true,
      })
      .firestore();

    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).set(buildWorkspacePayload(uid))
    );

    const invalidEstimatedValues: unknown[] = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1,
      -0.01,
      100_000_001,
      100_000_000.01,
      '1500',
      true,
      false,
      null,
      [1500],
      { amount: 1500 },
    ];

    for (const badVal of invalidEstimatedValues) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_est`).set(
          buildLeadPayload(uid, 'lead_bad_est', {
            estimatedValue: badVal,
          })
        )
      );
    }

    // Out-of-range & non-finite recurringIntervalDays [0, 3650], aiScore [0, 100], followUpCount [0, 100]
    for (const badRecurring of [
      -1,
      3651,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '30',
      null,
    ]) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_rec`).set(
          buildLeadPayload(uid, 'lead_bad_rec', {
            recurringIntervalDays: badRecurring,
          })
        )
      );
    }

    for (const badScore of [-1, 101, Number.NaN, Number.NEGATIVE_INFINITY, '80']) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_score`).set(
          buildLeadPayload(uid, 'lead_bad_score', {
            aiScore: badScore,
          })
        )
      );
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_fup`).set(
          buildLeadPayload(uid, 'lead_bad_fup', {
            followUpCount: badScore,
          })
        )
      );
    }

    // Out-of-range & non-finite customField numbers [-1e12, 1e12]
    for (const badCfNum of [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -1_000_000_000_001,
      1_000_000_000_001,
      null,
      [1],
      { nested: 1 },
    ]) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_cf_num`).set(
          buildLeadPayload(uid, 'lead_bad_cf_num', {
            customFields: { bad_metric: badCfNum },
          })
        )
      );
    }

    // Direct HTTP v1 REST IEEE-754 special floats ("NaN", "Infinity", "-Infinity") -> 403 PERMISSION_DENIED
    const jwt = createEmulatorUnsecuredJwt(PROJECT_ID, uid, {
      email: 'owner@example.com',
      email_verified: true,
    });
    for (const specialFloat of ['NaN', 'Infinity', '-Infinity']) {
      const restSpecialRes = await rawRestCommit(jwt, [
        {
          update: {
            name: `${REST_RESOURCE_PREFIX}/workspaces/${uid}/leads/lead_rest_bad_${specialFloat.replace('-', 'neg_')}`,
            fields: {
              id: { stringValue: `lead_rest_bad_${specialFloat.replace('-', 'neg_')}` },
              ownerId: { stringValue: uid },
              workspaceId: { stringValue: uid },
              name: { stringValue: 'Taylor REST' },
              phone: { stringValue: '+15551234567' },
              email: { stringValue: 'taylor@example.com' },
              serviceName: { stringValue: 'Plumbing' },
              stage: { stringValue: 'New' },
              estimatedValue: { doubleValue: specialFloat },
              inquiryDate: { stringValue: '2026-06-15T12:00:00.000Z' },
              lastContactedDate: { stringValue: '2026-06-15T12:00:00.000Z' },
              lastServiceDate: { stringValue: '' },
              recurringIntervalDays: { integerValue: '30' },
              preferredLanguage: { stringValue: 'English' },
              source: { stringValue: 'Website Form' },
              notes: { stringValue: '' },
              lostReason: { stringValue: '' },
              isSample: { booleanValue: false },
              hasDraft: { booleanValue: false },
              draftSubject: { stringValue: '' },
              draftMessage: { stringValue: '' },
              draftLanguage: { stringValue: '' },
              draftChannel: { stringValue: '' },
              draftSavedDate: { stringValue: '' },
            },
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
      ]);
      assert.equal(restSpecialRes.status, 403, restSpecialRes.bodyText);
    }
  });

  it('4. Bug 2: supports Lead creation with omitted customFields, empty customFields:{}, 1..10 numeric customFields, and all 41 Lead fields populated while enforcing every customField key/value constraint', async () => {
    const uid = 'owner_cf_create';
    const ownerDb = testEnv
      .authenticatedContext(uid, {
        email: 'owner@example.com',
        email_verified: true,
      })
      .firestore();

    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).set(buildWorkspacePayload(uid))
    );

    // A) Empty customFields: {}
    await assertSucceeds(
      ownerDb
        .doc(`workspaces/${uid}/leads/lead_cf_empty`)
        .set(buildLeadPayload(uid, 'lead_cf_empty', { customFields: {} }))
    );

    // B) Omitted customFields key
    const omittedPayload = buildLeadPayload(uid, 'lead_cf_omitted') as Record<
      string,
      unknown
    >;
    delete omittedPayload.customFields;
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_cf_omitted`).set(omittedPayload)
    );

    // C) 10 valid numeric customFields (ints, floats, negative, zero, bounds)
    const tenNumericCf: Record<string, number> = {
      num_0: 0,
      num_1: 1,
      num_2: -500,
      num_3: 19.99,
      num_4: -250.75,
      num_5: 1_000_000_000_000,
      num_6: -1_000_000_000_000,
      num_7: 3.1415926,
      num_8: 42000,
      num_9: 0.0001,
    };
    await assertSucceeds(
      ownerDb
        .doc(`workspaces/${uid}/leads/lead_cf_10_num`)
        .set(buildLeadPayload(uid, 'lead_cf_10_num', { customFields: tenNumericCf }))
    );

    // D) Maximum-complexity Lead with ALL 41 allowed keys + 10 mixed customFields (200-char strings, empty string, bools, floats, ints)
    const maxLenString200 = 'A'.repeat(200);
    const maxLenKey60 = 'k'.repeat(60);
    const tenMaxStringsCf: Record<string, string | number | boolean> = {
      [maxLenKey60]: maxLenString200,
      str_field_2: maxLenString200,
      str_field_3: maxLenString200,
      str_field_4: maxLenString200,
      str_field_5: maxLenString200,
      str_empty_6: '',
      bool_true_7: true,
      bool_false_8: false,
      flt_val_9: 98765.4321,
      int_val_10: -123456,
    };

    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_all_41_keys`).set(
        buildLeadPayload(uid, 'lead_all_41_keys', {
          companyName: 'Enterprise Commercial Holdings Inc.',
          customFields: tenMaxStringsCf,
          doNotContact: false,
          aiScore: 95,
          aiPriority: 'High',
          aiQualifiedSummary: 'Commercial multi-unit replacement inquiry.',
          aiMissingInfo: 'Confirm roof access window.',
          aiNextAction: 'Send formal PDF proposal today.',
          aiQualifiedAt: '2026-06-15T12:01:00.000Z',
          automationStatus: 'scheduled',
          nextFollowUpAt: '2026-06-16T14:00:00.000Z',
          followUpCount: 1,
          lastInboundAt: '2026-06-15T11:59:00.000Z',
          smsOptIn: true,
          hasDraft: true,
          draftSubject: 'Proposal for Taylor Properties',
          draftMessage: 'Hi Taylor, please review the attached estimate.',
          draftLanguage: 'English',
          draftChannel: 'Email',
          draftSavedDate: '2026-06-15T12:02:00.000Z',
        })
      )
    );

    // E) Strict customFields negative checks (must NOT be weakened!)
    // E1: 11 custom fields (> 10 limit)
    const elevenCf: Record<string, number> = { ...tenNumericCf, extra_11: 11 };
    await assertFails(
      ownerDb
        .doc(`workspaces/${uid}/leads/lead_cf_11`)
        .set(buildLeadPayload(uid, 'lead_cf_11', { customFields: elevenCf }))
    );

    // E2: Forbidden prototype-pollution & dunder keys + invalid key formats
    const badKeys = [
      'constructor',
      'prototype',
      '__proto__',
      '__defineGetter__',
      '__dunder__',
      '',
      'k'.repeat(61),
      ' leading_space',
      'trailing_space ',
      'has<angle>',
      'has\nnewline',
      'has\ttab',
    ];
    for (const badKey of badKeys) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_key`).set(
          buildLeadPayload(uid, 'lead_bad_key', {
            customFields: { [badKey]: 'valid_val' },
          })
        )
      );
    }

    // E3: Invalid customField string values (>200 chars, angle brackets, control chars, edge whitespace)
    const badStringValues = [
      'X'.repeat(201),
      '<script>alert(1)</script>',
      'line1\nline2',
      'tab\there',
      ' leading',
      'trailing ',
    ];
    for (const badStr of badStringValues) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_bad_cf_str`).set(
          buildLeadPayload(uid, 'lead_bad_cf_str', {
            customFields: { valid_key: badStr },
          })
        )
      );
    }

    // E4: Non-map customFields rejected
    for (const nonMap of ['{}', [1, 2], null, 123, true]) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_non_map_cf`).set(
          buildLeadPayload(uid, 'lead_non_map_cf', {
            customFields: nonMap,
          })
        )
      );
    }

    // E5: Explicit null on optional Lead fields must be rejected (map.get default only applies when key is absent)
    for (const optKey of [
      'companyName',
      'doNotContact',
      'aiScore',
      'aiPriority',
      'aiQualifiedSummary',
      'aiMissingInfo',
      'aiNextAction',
      'aiQualifiedAt',
      'automationStatus',
      'nextFollowUpAt',
      'followUpCount',
      'lastInboundAt',
      'smsOptIn',
    ]) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_null_${optKey}`).set(
          buildLeadPayload(uid, `lead_null_${optKey}`, {
            [optKey]: null,
          })
        )
      );
    }

    // E6: Unicode 4-byte emoji code-point boundary parity (60-code-point key & 200-code-point value allowed; 61 & 201 rejected)
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_emoji_bounds_ok`).set(
        buildLeadPayload(uid, 'lead_emoji_bounds_ok', {
          customFields: {
            ['🚀'.repeat(60)]: '🚀'.repeat(200),
          },
        })
      )
    );
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/leads/lead_emoji_key_61`).set(
        buildLeadPayload(uid, 'lead_emoji_key_61', {
          customFields: {
            ['🚀'.repeat(61)]: 'valid',
          },
        })
      )
    );
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/leads/lead_emoji_val_201`).set(
        buildLeadPayload(uid, 'lead_emoji_val_201', {
          customFields: {
            valid_key: '🚀'.repeat(201),
          },
        })
      )
    );

    // E7: Underscore boundary keys ('_', '__', '___', '__a', '__a_', '__ _', '_ _' allowed; '____', '__a__' rejected)
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/leads/lead_underscore_ok`).set(
        buildLeadPayload(uid, 'lead_underscore_ok', {
          customFields: {
            _: 1,
            __: 2,
            ___: 3,
            __a: 4,
            __a_: 5,
            '__ _': 6,
            '_ _': 7,
          },
        })
      )
    );
    for (const dunderKey of ['____', '__a__', '__x_y__']) {
      await assertFails(
        ownerDb.doc(`workspaces/${uid}/leads/lead_dunder_bad`).set(
          buildLeadPayload(uid, 'lead_dunder_bad', {
            customFields: { [dunderKey]: 1 },
          })
        )
      );
    }

    // E8: Omitting ANY of the 26 required Lead keys must fail closed, and shadow keys must fail closed
    const requiredLeadKeys = [
      'id',
      'ownerId',
      'workspaceId',
      'name',
      'phone',
      'email',
      'serviceName',
      'stage',
      'estimatedValue',
      'inquiryDate',
      'lastContactedDate',
      'lastServiceDate',
      'recurringIntervalDays',
      'preferredLanguage',
      'source',
      'notes',
      'lostReason',
      'isSample',
      'hasDraft',
      'draftSubject',
      'draftMessage',
      'draftLanguage',
      'draftChannel',
      'draftSavedDate',
      'createdAt',
      'updatedAt',
    ];
    for (const reqKey of requiredLeadKeys) {
      const missingKeyPayload = buildLeadPayload(
        uid,
        `lead_missing_${reqKey}`
      ) as Record<string, unknown>;
      delete missingKeyPayload[reqKey];
      await assertFails(
        ownerDb
          .doc(`workspaces/${uid}/leads/lead_missing_${reqKey}`)
          .set(missingKeyPayload)
      );
    }
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/leads/lead_shadow_create`).set(
        buildLeadPayload(uid, 'lead_shadow_create', {
          ghostField: true,
        })
      )
    );
  });

  it('5. Bug 2: supports ALL FOUR Lead update actions with both empty customFields:{} and 10 populated customFields, while preserving all update security invariants', async () => {
    const uid = 'owner_lead_updates';
    const ownerDb = testEnv
      .authenticatedContext(uid, {
        email: 'owner@example.com',
        email_verified: true,
      })
      .firestore();

    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).set(buildWorkspacePayload(uid))
    );

    // Lead A: Empty customFields: {}
    const emptyCfRef = ownerDb.doc(`workspaces/${uid}/leads/lead_empty_cf`);
    await assertSucceeds(
      emptyCfRef.set(buildLeadPayload(uid, 'lead_empty_cf', { customFields: {} }))
    );

    // Lead B: 10 populated customFields (worst-case mix of 200-char strings, floats, ints, bools)
    const populatedCf: Record<string, string | number | boolean> = {
      roof_sqft: 3250.5,
      stories: 2,
      warranty_years: 10,
      discount_rate: 7.25,
      gate_code: 'NorthGate-4421',
      inspector_note: 'R'.repeat(200),
      referral_partner: 'M'.repeat(200),
      permit_status: 'P'.repeat(200),
      urgent_flag: true,
      promo_applied: false,
    };
    const popCfRef = ownerDb.doc(`workspaces/${uid}/leads/lead_pop_cf`);
    await assertSucceeds(
      popCfRef.set(
        buildLeadPayload(uid, 'lead_pop_cf', {
          customFields: populatedCf,
          aiScore: 70,
          aiPriority: 'Medium',
          automationStatus: 'idle',
          followUpCount: 0,
        })
      )
    );

    for (const ref of [emptyCfRef, popCfRef]) {
      // Action 1: Pipeline Stage & Contact Date Quick Update
      await assertSucceeds(
        ref.update({
          stage: 'Contacted',
          lastContactedDate: '2026-06-16T09:00:00.000Z',
          lastServiceDate: '',
          updatedAt: clientServerTimestamp(),
        })
      );

      // Action 2: Save AI Follow-Up Draft & Mark Contacted
      await assertSucceeds(
        ref.update({
          stage: 'Quoted',
          lastContactedDate: '2026-06-16T10:00:00.000Z',
          hasDraft: true,
          draftSubject: 'Updated Estimate',
          draftMessage: 'Hi Taylor, here is your updated quote.',
          draftLanguage: 'English',
          draftChannel: 'Email',
          draftSavedDate: '2026-06-16T10:00:00.000Z',
          updatedAt: clientServerTimestamp(),
        })
      );

      // Action 3: Edit Full Customer Lead Details via LeadModal (with 10 customFields)
      await assertSucceeds(
        ref.update({
          name: 'Taylor Customer Updated',
          companyName: 'Taylor Commercial Group',
          phone: '+15559876543',
          email: 'taylor.updated@example.com',
          serviceName: 'Commercial Boiler & Heater Upgrade',
          stage: 'Quoted',
          estimatedValue: 4850.75,
          lastContactedDate: '2026-06-16T11:00:00.000Z',
          lastServiceDate: '2025-06-01',
          recurringIntervalDays: 180,
          preferredLanguage: 'English',
          source: 'Referral',
          notes: 'Reviewed commercial scope on call.',
          lostReason: '',
          customFields: populatedCf,
          doNotContact: false,
          smsOptIn: true,
          isSample: false,
          updatedAt: clientServerTimestamp(),
        })
      );

      // Action 4: Autopilot AI Qualification, Scheduling & Reply CRM Sync (all 25 Action-4 keys on 10-CF Lead!)
      await assertSucceeds(
        ref.update({
          stage: 'Won',
          notes: 'Customer approved quote via reply.',
          lostReason: '',
          lastContactedDate: '2026-06-16T12:00:00.000Z',
          lastServiceDate: '2026-06-16',
          doNotContact: false,
          aiScore: 99,
          aiPriority: 'High',
          aiQualifiedSummary: 'Confirmed commercial installation.',
          aiMissingInfo: '',
          aiNextAction: 'Confirm technician dispatch.',
          aiQualifiedAt: '2026-06-16T12:00:00.000Z',
          automationStatus: 'completed',
          nextFollowUpAt: '',
          followUpCount: 2,
          lastInboundAt: '2026-06-16T11:58:00.000Z',
          smsOptIn: true,
          hasDraft: false,
          draftSubject: '',
          draftMessage: '',
          draftLanguage: '',
          draftChannel: '',
          draftSavedDate: '',
          updatedAt: clientServerTimestamp(),
        })
      );
    }

    // Security invariants on Lead update must STILL fail closed:
    // 5a: Mutating immutable inquiryDate, ownerId, workspaceId, or createdAt -> rejected
    await assertFails(
      popCfRef.update({
        inquiryDate: '2099-01-01T00:00:00.000Z',
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      popCfRef.update({
        ownerId: 'someone_else',
        updatedAt: clientServerTimestamp(),
      })
    );
    // 5b: Shadow key injection on update -> rejected
    await assertFails(
      popCfRef.update({
        stage: 'Won',
        isAdmin: true,
        updatedAt: clientServerTimestamp(),
      })
    );
    // 5c: Spoofed client timestamp (not request.time) -> rejected
    await assertFails(
      popCfRef.update({
        stage: 'Contacted',
        lastContactedDate: '2026-06-16T12:30:00.000Z',
        lastServiceDate: '',
        updatedAt: ClientTimestamp.fromMillis(Date.now() - 60_000),
      })
    );
    // 5d: Opt-out guards on Action 2 (draft save when cur.doNotContact == true and automationStatus == 'completed')
    // and Action 4 (cannot schedule follow-up when inc.doNotContact == true)
    await assertSucceeds(
      popCfRef.update({
        doNotContact: true,
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      popCfRef.update({
        stage: 'Quoted',
        lastContactedDate: '2026-06-16T13:00:00.000Z',
        hasDraft: true,
        draftSubject: 'Illegal Draft After Opt-Out',
        draftMessage: 'Should be blocked by doNotContact gate!',
        draftLanguage: 'English',
        draftChannel: 'Email',
        draftSavedDate: '2026-06-16T13:00:00.000Z',
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      popCfRef.update({
        doNotContact: true,
        automationStatus: 'scheduled',
        nextFollowUpAt: '2026-06-20T14:00:00.000Z',
        updatedAt: clientServerTimestamp(),
      })
    );
  });

  it('6. rejects cross-user, unverified-email, unauthenticated, and orphaned-workspace access across CRM collections', async () => {
    const ownerUid = 'owner_alice';
    const otherUid = 'owner_bob';

    const aliceDb = testEnv
      .authenticatedContext(ownerUid, {
        email: 'alice@example.com',
        email_verified: true,
      })
      .firestore();
    const bobDb = testEnv
      .authenticatedContext(otherUid, {
        email: 'bob@example.com',
        email_verified: true,
      })
      .firestore();
    const unverifiedAliceDb = testEnv
      .authenticatedContext(ownerUid, {
        email: 'alice@example.com',
        email_verified: false,
      })
      .firestore();
    const unauthDb = testEnv.unauthenticatedContext().firestore();

    await assertSucceeds(
      aliceDb
        .doc(`workspaces/${ownerUid}`)
        .set(buildWorkspacePayload(ownerUid))
    );
    await assertSucceeds(
      aliceDb
        .doc(`workspaces/${ownerUid}/leads/lead_1`)
        .set(buildLeadPayload(ownerUid, 'lead_1'))
    );

    // Cross-user Bob denied on read, list, create, update, delete of Alice's workspace & leads
    await assertFails(bobDb.doc(`workspaces/${ownerUid}`).get());
    await assertFails(bobDb.doc(`workspaces/${ownerUid}/leads/lead_1`).get());
    await assertFails(
      bobDb
        .collection(`workspaces/${ownerUid}/leads`)
        .where('ownerId', '==', ownerUid)
        .get()
    );
    await assertFails(
      bobDb
        .doc(`workspaces/${ownerUid}/leads/lead_2`)
        .set(buildLeadPayload(ownerUid, 'lead_2'))
    );
    await assertFails(
      bobDb.doc(`workspaces/${ownerUid}/leads/lead_1`).update({
        stage: 'Lost',
        lastContactedDate: '2026-06-16T00:00:00.000Z',
        lastServiceDate: '',
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      bobDb.doc(`workspaces/${ownerUid}/leads/lead_1`).delete()
    );

    // Unverified email denied even for matching UID
    await assertFails(unverifiedAliceDb.doc(`workspaces/${ownerUid}`).get());
    await assertFails(
      unverifiedAliceDb.doc(`workspaces/${ownerUid}/leads/lead_1`).get()
    );

    // Unauthenticated denied across workspace & leads
    await assertFails(unauthDb.doc(`workspaces/${ownerUid}`).get());
    await assertFails(
      unauthDb.doc(`workspaces/${ownerUid}/leads/lead_1`).get()
    );
    await assertFails(
      unauthDb
        .doc(`workspaces/${ownerUid}/leads/lead_unauth`)
        .set(buildLeadPayload(ownerUid, 'lead_unauth'))
    );

    // Orphaned CRM write (Bob has NOT created /workspaces/owner_bob yet) -> denied by isParentWorkspaceOwner
    await assertFails(
      bobDb
        .doc(`workspaces/${otherUid}/leads/lead_orphan`)
        .set(buildLeadPayload(otherUid, 'lead_orphan'))
    );
    await assertFails(
      bobDb
        .doc(`workspaces/${otherUid}/autopilot/config`)
        .set(buildAutopilotConfigPayload(otherUid))
    );
  });

  it('7. preserves full CRM, Autopilot, FollowUpJob, Message, Appointment, ActivityLog, IdempotencyLock, WebhookEvent, and SupportRequest behavior & terminal-state locks', async () => {
    const uid = 'owner_full_crm';
    const ownerDb = testEnv
      .authenticatedContext(uid, {
        email: 'owner@example.com',
        email_verified: true,
      })
      .firestore();

    // 1) Workspace create & update; delete & list denied
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).set(buildWorkspacePayload(uid))
    );
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}`).update({
        businessName: 'Apex Plumbing Pro',
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(ownerDb.collection('workspaces').get());
    await assertFails(ownerDb.doc(`workspaces/${uid}`).delete());

    // 2) Lead create
    await assertSucceeds(
      ownerDb
        .doc(`workspaces/${uid}/leads/lead_1`)
        .set(buildLeadPayload(uid, 'lead_1'))
    );

    // 3) Autopilot config create, get, update; non-'config' ID, businessHoursEnd <= Start, and delete denied
    await assertSucceeds(
      ownerDb
        .doc(`workspaces/${uid}/autopilot/config`)
        .set(buildAutopilotConfigPayload(uid))
    );
    await assertSucceeds(ownerDb.doc(`workspaces/${uid}/autopilot/config`).get());
    await assertSucceeds(
      ownerDb.doc(`workspaces/${uid}/autopilot/config`).update({
        maxDailyMessages: 120,
        followupDelayHours: 12,
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      ownerDb
        .doc(`workspaces/${uid}/autopilot/other_id`)
        .set(buildAutopilotConfigPayload(uid))
    );
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/autopilot/config`).update({
        businessHoursStart: 18,
        businessHoursEnd: 9,
        updatedAt: clientServerTimestamp(),
      })
    );
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/autopilot/config`).delete()
    );

    // 4) FollowUpJob create, get, list, update + terminal-state lock on 'completed'
    const jobRef = ownerDb.doc(`workspaces/${uid}/followupJobs/job_1`);
    await assertSucceeds(
      jobRef.set(buildFollowUpJobPayload(uid, 'job_1', 'lead_1'))
    );
    await assertSucceeds(jobRef.get());
    await assertSucceeds(
      ownerDb
        .collection(`workspaces/${uid}/followupJobs`)
        .where('ownerId', '==', uid)
        .get()
    );
    await assertSucceeds(
      jobRef.update({
        status: 'completed',
        attempts: 1,
        updatedAt: clientServerTimestamp(),
      })
    );
    // Terminal state lock: completed job cannot be modified
    await assertFails(
      jobRef.update({
        status: 'scheduled',
        updatedAt: clientServerTimestamp(),
      })
    );
    // Non-existent leadId rejected on FollowUpJob create
    await assertFails(
      ownerDb
        .doc(`workspaces/${uid}/followupJobs/job_orphan_lead`)
        .set(buildFollowUpJobPayload(uid, 'job_orphan_lead', 'missing_lead'))
    );

    // 5) Messages create, update + provider honesty invariant + terminal-state lock on 'failed'
    const msgRef = ownerDb.doc(`workspaces/${uid}/messages/msg_1`);
    await assertSucceeds(
      msgRef.set(buildMessagePayload(uid, 'msg_1', 'lead_1'))
    );
    await assertSucceeds(
      msgRef.update({
        status: 'failed',
        errorCode: 'BOUNCE',
        errorMessage: 'Mailbox unavailable',
        updatedAt: clientServerTimestamp(),
      })
    );
    // Terminal state lock: failed message cannot be modified
    await assertFails(
      msgRef.update({
        status: 'sent',
        updatedAt: clientServerTimestamp(),
      })
    );
    // Provider honesty invariant: simulated provider cannot claim isSimulated: false
    await assertFails(
      ownerDb.doc(`workspaces/${uid}/messages/msg_fake_live`).set(
        buildMessagePayload(uid, 'msg_fake_live', 'lead_1', {
          provider: 'simulated',
          isSimulated: false,
        })
      )
    );

    // 6) Appointments create (float estimatedValue), update + terminal-state lock on 'canceled'
    const apptRef = ownerDb.doc(`workspaces/${uid}/appointments/appt_1`);
    await assertSucceeds(
      apptRef.set(
        buildAppointmentPayload(uid, 'appt_1', 'lead_1', {
          estimatedValue: 1899.5,
        })
      )
    );
    await assertSucceeds(
      apptRef.update({
        status: 'canceled',
        estimatedValue: 0,
        updatedAt: clientServerTimestamp(),
      })
    );
    // Terminal state lock: canceled appointment cannot be reactivated
    await assertFails(
      apptRef.update({
        status: 'confirmed',
        updatedAt: clientServerTimestamp(),
      })
    );

    // 7) ActivityLogs & IdempotencyLocks write-once immutability
    const logRef = ownerDb.doc(`workspaces/${uid}/activityLogs/log_1`);
    await assertSucceeds(
      logRef.set({
        id: 'log_1',
        ownerId: uid,
        workspaceId: uid,
        leadId: 'lead_1',
        leadName: 'Taylor Customer',
        category: 'appointment',
        title: 'Appointment canceled',
        detail: 'Customer requested reschedule',
        channel: '',
        provider: '',
        isSimulated: false,
        actor: 'owner',
        createdAt: clientServerTimestamp(),
      })
    );
    await assertFails(logRef.update({ title: 'Tampered' }));
    await assertFails(logRef.delete());

    const lockRef = ownerDb.doc(`workspaces/${uid}/idempotencyLocks/lock_1`);
    await assertSucceeds(
      lockRef.set({
        id: 'lock_1',
        ownerId: uid,
        workspaceId: uid,
        scope: 'send',
        targetId: 'job_1',
        createdAt: clientServerTimestamp(),
      })
    );
    await assertFails(lockRef.update({ scope: 'tampered' }));
    await assertFails(lockRef.delete());

    // 8) WebhookEvents server-only default deny
    await assertFails(ownerDb.doc('webhookEvents/evt_1').get());
    await assertFails(
      ownerDb.doc('webhookEvents/evt_1').set({
        id: 'evt_1',
        provider: 'twilio',
        processedAt: clientServerTimestamp(),
      })
    );

    // 9) SupportRequests create, submitter get, non-submitter deny, bootstrapped admin allow
    await assertSucceeds(
      ownerDb.doc('supportRequests/RP-20260616-TICKET1').set({
        id: 'RP-20260616-TICKET1',
        name: 'Jordan Owner',
        email: 'owner@example.com',
        category: 'Technical Issue',
        subject: 'Question on custom fields',
        message: 'Testing custom fields save on Lead modal.',
        businessName: 'Apex Plumbing',
        submitterUid: uid,
        isAuthenticated: true,
        status: 'open',
        sourcePath: '/support',
        createdAt: clientServerTimestamp(),
      })
    );
    await assertSucceeds(
      ownerDb.doc('supportRequests/RP-20260616-TICKET1').get()
    );

    const otherDb = testEnv
      .authenticatedContext('other_user', {
        email: 'other@example.com',
        email_verified: true,
      })
      .firestore();
    await assertFails(otherDb.doc('supportRequests/RP-20260616-TICKET1').get());

    const adminDb = testEnv
      .authenticatedContext('bootstrapped_admin_uid', {
        email: 'noman12.NK@gmail.com',
        email_verified: true,
      })
      .firestore();
    await assertSucceeds(
      adminDb.doc('supportRequests/RP-20260616-TICKET1').get()
    );
  });
});
