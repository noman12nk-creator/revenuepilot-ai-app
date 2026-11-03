
import crypto from 'node:crypto';
import type { Firestore as AdminFirestore } from 'firebase-admin/firestore';
import { FieldValue as AdminFieldValue } from 'firebase-admin/firestore';

export const STUDIO_DAILY_AI_LIMIT = 10 as const;

export interface QuotaReservationSuccess {
  ok: true;
  dayKey: string;
  usedCount: number;
  dailyLimit: typeof STUDIO_DAILY_AI_LIMIT;
  remaining: number;
  requestId: string;
  attempts: number;
  commitAttempts: number;
  rolloverRetries: number;
}

export type QuotaFailureCode =
  | 'DAILY_AI_LIMIT_REACHED'
  | 'QUOTA_CONTENTION_EXHAUSTED'
  | 'QUOTA_STORE_CORRUPT_UPDATE_TIME'
  | 'QUOTA_PERMISSION_DENIED'
  | 'QUOTA_UNAUTHENTICATED'
  | 'QUOTA_INVALID_ARGUMENT'
  | 'QUOTA_STORE_UNAVAILABLE';

export interface QuotaReservationFailure {
  ok: false;
  status: 401 | 403 | 429 | 500 | 503;
  code: QuotaFailureCode;
  message: string;
  dayKey: string;
  dailyLimit: typeof STUDIO_DAILY_AI_LIMIT;
  usedCount?: number;
  remaining?: number;
  attempts: number;
  commitAttempts: number;
  rolloverRetries: number;
}

export type QuotaReservationResult =
  | QuotaReservationSuccess
  | QuotaReservationFailure;

export function getUtcDayKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function base64UrlEncodeJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Emulator-only unsigned JWT. Never accepted by production Firebase services.
 */
export function createEmulatorUnsecuredJwt(
  projectId: string,
  uid: string,
  extraClaims: Record<string, unknown> = {}
): string {
  const header = { alg: 'none', typ: 'JWT' };
  const nowSec = Math.floor(Date.now() / 1000);

  const payload: Record<string, unknown> = {
    ...extraClaims,
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    iat: 0,
    exp: nowSec + 3600,
    auth_time: 0,
    sub: uid,
    user_id: uid,
    firebase: {
      sign_in_provider: 'custom',
      identities: {},
    },
  };

  return `${base64UrlEncodeJson(header)}.${base64UrlEncodeJson(payload)}.`;
}

export function encodeRestValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }

  if (typeof value === 'boolean') {
    return { booleanValue: value };
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('INVALID_FIRESTORE_NUMBER');
    }

    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }

    return { doubleValue: value };
  }

  if (typeof value === 'string') {
    return { stringValue: value };
  }

  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => encodeRestValue(item)),
      },
    };
  }

  if (typeof value === 'object') {
    const fields: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (item !== undefined) {
        fields[key] = encodeRestValue(item);
      }
    }

    return { mapValue: { fields } };
  }

  throw new Error('UNSUPPORTED_FIRESTORE_VALUE');
}

export function decodeRestValue(
  raw: Record<string, unknown> | undefined
): unknown {
  if (!raw) return undefined;

  if ('stringValue' in raw) return String(raw.stringValue ?? '');
  if ('booleanValue' in raw) return Boolean(raw.booleanValue);
  if ('integerValue' in raw) return Number(raw.integerValue);
  if ('doubleValue' in raw) return Number(raw.doubleValue);
  if ('timestampValue' in raw) return String(raw.timestampValue ?? '');
  if ('nullValue' in raw) return null;

  if ('arrayValue' in raw) {
    const arrObj = raw.arrayValue as {
      values?: Array<Record<string, unknown>>;
    };

    return Array.isArray(arrObj?.values)
      ? arrObj.values.map((value) => decodeRestValue(value))
      : [];
  }

  if ('mapValue' in raw) {
    const mapObj = raw.mapValue as {
      fields?: Record<string, Record<string, unknown>>;
    };

    const output: Record<string, unknown> = {};

    if (mapObj?.fields) {
      for (const [key, value] of Object.entries(mapObj.fields)) {
        output[key] = decodeRestValue(value);
      }
    }

    return output;
  }

  return undefined;
}

export interface DecodedRestQuotaDoc {
  name: string;
  id: string;
  createTime: string;
  updateTime: string;
  data: Record<string, unknown>;
  rawFields: Record<string, Record<string, unknown>>;
}

export function decodeRestQuotaDoc(
  docObj: Record<string, unknown>
): DecodedRestQuotaDoc {
  const fullName = typeof docObj.name === 'string' ? docObj.name : '';
  const id = fullName.split('/').pop() || '';
  const createTime =
    typeof docObj.createTime === 'string' ? docObj.createTime : '';
  const updateTime =
    typeof docObj.updateTime === 'string' ? docObj.updateTime : '';

  const rawFields = (docObj.fields || {}) as Record<
    string,
    Record<string, unknown>
  >;

  const data: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(rawFields)) {
    data[key] = decodeRestValue(value);
  }

  return { name: fullName, id, createTime, updateTime, data, rawFields };
}

export type ClassifiedRestErrorKind =
  | 'CAS_CONTENTION'
  | 'PERMISSION_DENIED'
  | 'UNAUTHENTICATED'
  | 'INVALID_ARGUMENT'
  | 'STORE_UNAVAILABLE';

export interface ClassifiedRestError {
  kind: ClassifiedRestErrorKind;
  httpStatus: number;
  grpcStatus: string;
  message: string;
}

export function classifyFirestoreRestError(
  httpStatus: number,
  bodyText: string
): ClassifiedRestError {
  let grpcStatus = '';
  let message = bodyText.slice(0, 400);

  try {
    const parsed = JSON.parse(bodyText) as
      | { error?: { status?: string; message?: string } }
      | Array<{ error?: { status?: string; message?: string } }>;

    const errorObject = Array.isArray(parsed)
      ? parsed[0]?.error
      : parsed?.error;

    if (errorObject?.status) grpcStatus = String(errorObject.status);
    if (errorObject?.message) message = String(errorObject.message);
  } catch {
    // Non-JSON error body.
  }

  if (
    grpcStatus === 'ALREADY_EXISTS' ||
    grpcStatus === 'FAILED_PRECONDITION' ||
    grpcStatus === 'ABORTED' ||
    httpStatus === 409
  ) {
    return { kind: 'CAS_CONTENTION', httpStatus, grpcStatus, message };
  }

  if (httpStatus === 403 || grpcStatus === 'PERMISSION_DENIED') {
    return { kind: 'PERMISSION_DENIED', httpStatus, grpcStatus, message };
  }

  if (httpStatus === 401 || grpcStatus === 'UNAUTHENTICATED') {
    return { kind: 'UNAUTHENTICATED', httpStatus, grpcStatus, message };
  }

  if (httpStatus === 400 || grpcStatus === 'INVALID_ARGUMENT') {
    return { kind: 'INVALID_ARGUMENT', httpStatus, grpcStatus, message };
  }

  return { kind: 'STORE_UNAVAILABLE', httpStatus, grpcStatus, message };
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidUsedCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= STUDIO_DAILY_AI_LIMIT
  );
}

function failure(
  status: QuotaReservationFailure['status'],
  code: QuotaFailureCode,
  message: string,
  dayKey: string,
  attempts: number,
  commitAttempts: number,
  rolloverRetries: number
): QuotaReservationFailure {
  return {
    ok: false,
    status,
    code,
    message,
    dayKey,
    dailyLimit: STUDIO_DAILY_AI_LIMIT,
    attempts,
    commitAttempts,
    rolloverRetries,
  };
}

/**
 * Mode 1: Admin SDK transaction reservation.
 */
export async function reserveQuotaAdminTransaction(params: {
  adminDb: AdminFirestore;
  uid: string;
  requestId?: string;
  nowFn?: () => Date;
  maxAttempts?: number;
}): Promise<QuotaReservationResult> {
  const nowFn = params.nowFn ?? (() => new Date());
  const requestId = params.requestId ?? `req-${crypto.randomUUID()}`;
  const maxAttempts = params.maxAttempts ?? 15;
  const dayKey = getUtcDayKey(nowFn());

  if (
    !params.uid ||
    typeof params.uid !== 'string' ||
    !VALID_ID_REGEX.test(params.uid)
  ) {
    return failure(
      401,
      'QUOTA_UNAUTHENTICATED',
      'Verified UID required.',
      dayKey,
      0,
      0,
      0
    );
  }

  const workspaceRef = params.adminDb.collection('workspaces').doc(params.uid);
  const quotaRef = workspaceRef.collection('studioAiQuotas').doc(dayKey);

  let attempts = 0;

  try {
    const txResult = await params.adminDb.runTransaction(
      async (tx) => {
        attempts += 1;

        const [workspaceSnap, quotaSnap] = await Promise.all([
          tx.get(workspaceRef),
          tx.get(quotaRef),
        ]);

        if (
          workspaceSnap.exists &&
          workspaceSnap.data()?.ownerId !== params.uid
        ) {
          return { kind: 'permission_denied' as const };
        }

        if (!quotaSnap.exists) {
          tx.create(quotaRef, {
            ownerId: params.uid,
            workspaceId: params.uid,
            dayKey,
            usedCount: 1,
            dailyLimit: STUDIO_DAILY_AI_LIMIT,
            lastRequestId: requestId,
            createdAt: AdminFieldValue.serverTimestamp(),
            updatedAt: AdminFieldValue.serverTimestamp(),
          });

          return { kind: 'reserved' as const, usedCount: 1 };
        }

        const data = quotaSnap.data() || {};

        if (
          data.ownerId !== params.uid ||
          data.workspaceId !== params.uid ||
          data.dayKey !== dayKey
        ) {
          return { kind: 'permission_denied' as const };
        }

        const currentUsed = data.usedCount;

        if (!isValidUsedCount(currentUsed)) {
          throw new Error('CORRUPT_QUOTA_USED_COUNT');
        }

        if (currentUsed >= STUDIO_DAILY_AI_LIMIT) {
          return { kind: 'exceeded' as const, usedCount: currentUsed };
        }

        const nextUsed = currentUsed + 1;

        tx.update(quotaRef, {
          usedCount: nextUsed,
          lastRequestId: requestId,
          updatedAt: AdminFieldValue.serverTimestamp(),
        });

        return { kind: 'reserved' as const, usedCount: nextUsed };
      },
      { maxAttempts }
    );

    if (txResult.kind === 'permission_denied') {
      return failure(
        403,
        'QUOTA_PERMISSION_DENIED',
        'Workspace or quota ownership mismatch.',
        dayKey,
        attempts,
        attempts,
        0
      );
    }

    if (txResult.kind === 'exceeded') {
      return {
        ...failure(
          429,
          'DAILY_AI_LIMIT_REACHED',
          `Daily AI generation limit of ${STUDIO_DAILY_AI_LIMIT} reached for ${dayKey} UTC.`,
          dayKey,
          attempts,
          attempts,
          0
        ),
        usedCount: txResult.usedCount,
        remaining: 0,
      };
    }

    return {
      ok: true,
      dayKey,
      usedCount: txResult.usedCount,
      dailyLimit: STUDIO_DAILY_AI_LIMIT,
      remaining: STUDIO_DAILY_AI_LIMIT - txResult.usedCount,
      requestId,
      attempts,
      commitAttempts: attempts,
      rolloverRetries: 0,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';

    return failure(
      503,
      'QUOTA_STORE_UNAVAILABLE',
      `Admin quota transaction failed closed: ${message}`,
      dayKey,
      attempts,
      attempts,
      0
    );
  }
}

export interface RestCasWriteCapture {
  url: string;
  method: string;
  phase: 'initial_get' | 'commit' | 'conflict_verify_get';
  bodyObj?: Record<string, unknown>;
}

/**
 * Mode 2: Firestore REST Compare-And-Swap reservation.
 */
export async function reserveQuotaRestCas(params: {
  baseDocumentsUrl: string;
  documentResourcePrefix: string;
  uid: string;
  idToken: string;
  requestId?: string;
  nowFn?: () => Date;
  fetchImpl?: typeof fetch;
  maxCasAttempts?: number;
  maxRolloverRetries?: number;
  baseBackoffMs?: number;
  onRequestCapture?: (req: RestCasWriteCapture) => void;
}): Promise<QuotaReservationResult> {
  const nowFn = params.nowFn ?? (() => new Date());
  const fetchFn = params.fetchImpl ?? fetch;
  const maxCasAttempts = params.maxCasAttempts ?? 12;
  const maxRolloverRetries = params.maxRolloverRetries ?? 1;
  const baseBackoffMs = params.baseBackoffMs ?? 8;
  const requestId = params.requestId ?? `req-${crypto.randomUUID()}`;

  let rolloverRetries = 0;
  let totalAttempts = 0;
  let commitAttempts = 0;
  let attemptedDayKey = getUtcDayKey(nowFn());

  if (
    !params.uid ||
    !VALID_ID_REGEX.test(params.uid) ||
    !params.idToken
  ) {
    return failure(
      401,
      'QUOTA_UNAUTHENTICATED',
      'Verified UID and Bearer token are required.',
      attemptedDayKey,
      0,
      0,
      0
    );
  }

  if (
    !Number.isInteger(maxCasAttempts) ||
    maxCasAttempts < 1 ||
    maxCasAttempts > 50 ||
    !Number.isInteger(maxRolloverRetries) ||
    maxRolloverRetries < 0 ||
    maxRolloverRetries > 5 ||
    !Number.isFinite(baseBackoffMs) ||
    baseBackoffMs < 0 ||
    baseBackoffMs > 5000
  ) {
    return failure(
      500,
      'QUOTA_INVALID_ARGUMENT',
      'Invalid CAS retry configuration.',
      attemptedDayKey,
      0,
      0,
      0
    );
  }

  while (true) {
    let prefetchedAfterConflict:
      | DecodedRestQuotaDoc
      | null
      | undefined = undefined;

    for (
      let casAttempt = 1;
      casAttempt <= maxCasAttempts;
      casAttempt++
    ) {
      totalAttempts++;

      const relativePath =
        `workspaces/${encodeURIComponent(params.uid)}` +
        `/studioAiQuotas/${encodeURIComponent(attemptedDayKey)}`;

      const getUrl = `${params.baseDocumentsUrl}/${relativePath}`;
      let existingDoc: DecodedRestQuotaDoc | null = null;

      if (prefetchedAfterConflict !== undefined) {
        existingDoc = prefetchedAfterConflict;
        prefetchedAfterConflict = undefined;
      } else {
        try {
          params.onRequestCapture?.({
            url: getUrl,
            method: 'GET',
            phase: 'initial_get',
          });

          const getRes = await fetchFn(getUrl, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${params.idToken}`,
              Accept: 'application/json',
            },
          });

          if (getRes.status === 404) {
            existingDoc = null;
          } else if (!getRes.ok) {
            const errText = await getRes.text();
            const classified = classifyFirestoreRestError(
              getRes.status,
              errText
            );

            if (classified.kind === 'UNAUTHENTICATED') {
              return failure(
                401,
                'QUOTA_UNAUTHENTICATED',
                classified.message,
                attemptedDayKey,
                totalAttempts,
                commitAttempts,
                rolloverRetries
              );
            }

            if (classified.kind === 'PERMISSION_DENIED') {
              return failure(
                403,
                'QUOTA_PERMISSION_DENIED',
                classified.message,
                attemptedDayKey,
                totalAttempts,
                commitAttempts,
                rolloverRetries
              );
            }

            return failure(
              503,
              'QUOTA_STORE_UNAVAILABLE',
              classified.message,
              attemptedDayKey,
              totalAttempts,
              commitAttempts,
              rolloverRetries
            );
          } else {
            const rawJson = (await getRes.json()) as Record<string, unknown>;
            existingDoc = decodeRestQuotaDoc(rawJson);
          }
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown error';

          return failure(
            503,
            'QUOTA_STORE_UNAVAILABLE',
            `Quota GET failed closed: ${message}`,
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }
      }

      const commitUrl = `${params.baseDocumentsUrl}:commit`;
      const docResourceName =
        `${params.documentResourcePrefix}/workspaces/${params.uid}` +
        `/studioAiQuotas/${attemptedDayKey}`;

      let targetUsedCount = 1;
      let writeObj: Record<string, unknown>;

      if (!existingDoc) {
        writeObj = {
          update: {
            name: docResourceName,
            fields: {
              ownerId: encodeRestValue(params.uid),
              workspaceId: encodeRestValue(params.uid),
              dayKey: encodeRestValue(attemptedDayKey),
              usedCount: encodeRestValue(1),
              dailyLimit: encodeRestValue(STUDIO_DAILY_AI_LIMIT),
              lastRequestId: encodeRestValue(requestId),
            },
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        };
      } else {
        if (!existingDoc.updateTime.trim()) {
          return failure(
            500,
            'QUOTA_STORE_CORRUPT_UPDATE_TIME',
            'Quota document is missing updateTime.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (
          existingDoc.data.ownerId !== params.uid ||
          existingDoc.data.workspaceId !== params.uid ||
          existingDoc.data.dayKey !== attemptedDayKey
        ) {
          return failure(
            403,
            'QUOTA_PERMISSION_DENIED',
            'Quota document ownership or dayKey mismatch.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        const currentUsed = existingDoc.data.usedCount;

        if (!isValidUsedCount(currentUsed)) {
          return failure(
            503,
            'QUOTA_STORE_UNAVAILABLE',
            'Corrupt usedCount in quota document.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (currentUsed >= STUDIO_DAILY_AI_LIMIT) {
          return {
            ...failure(
              429,
              'DAILY_AI_LIMIT_REACHED',
              `Daily AI generation limit of ${STUDIO_DAILY_AI_LIMIT} reached for ${attemptedDayKey} UTC.`,
              attemptedDayKey,
              totalAttempts,
              commitAttempts,
              rolloverRetries
            ),
            usedCount: currentUsed,
            remaining: 0,
          };
        }

        targetUsedCount = currentUsed + 1;

        writeObj = {
          update: {
            name: docResourceName,
            fields: {
              usedCount: encodeRestValue(targetUsedCount),
              lastRequestId: encodeRestValue(requestId),
            },
          },
          updateMask: {
            fieldPaths: ['usedCount', 'lastRequestId'],
          },
          updateTransforms: [
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: {
            updateTime: existingDoc.updateTime,
          },
        };
      }

      const commitPayload = { writes: [writeObj] };
      let commitRes: Response;

      try {
        commitAttempts++;

        params.onRequestCapture?.({
          url: commitUrl,
          method: 'POST',
          phase: 'commit',
          bodyObj: commitPayload,
        });

        commitRes = await fetchFn(commitUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.idToken}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(commitPayload),
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown error';

        return failure(
          503,
          'QUOTA_STORE_UNAVAILABLE',
          `Quota COMMIT failed closed: ${message}`,
          attemptedDayKey,
          totalAttempts,
          commitAttempts,
          rolloverRetries
        );
      }

      if (commitRes.ok) {
        return {
          ok: true,
          dayKey: attemptedDayKey,
          usedCount: targetUsedCount,
          dailyLimit: STUDIO_DAILY_AI_LIMIT,
          remaining: STUDIO_DAILY_AI_LIMIT - targetUsedCount,
          requestId,
          attempts: totalAttempts,
          commitAttempts,
          rolloverRetries,
        };
      }

      const errBody = await commitRes.text();
      const classified = classifyFirestoreRestError(
        commitRes.status,
        errBody
      );

      if (classified.kind === 'CAS_CONTENTION') {
        if (casAttempt < maxCasAttempts) {
          const jitter =
            baseBackoffMs > 0
              ? Math.floor(
                  Math.random() * (baseBackoffMs * casAttempt + 4)
                )
              : 0;

          await sleep(jitter);
          continue;
        }

        return failure(
          503,
          'QUOTA_CONTENTION_EXHAUSTED',
          `Quota reservation contention exceeded ${maxCasAttempts} CAS attempts.`,
          attemptedDayKey,
          totalAttempts,
          commitAttempts,
          rolloverRetries
        );
      }

      if (classified.kind === 'PERMISSION_DENIED') {
        const freshDayKey = getUtcDayKey(nowFn());

        if (freshDayKey !== attemptedDayKey) {
          if (rolloverRetries < maxRolloverRetries) {
            rolloverRetries++;
            attemptedDayKey = freshDayKey;
            break;
          }

          return failure(
            403,
            'QUOTA_PERMISSION_DENIED',
            classified.message,
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        let afterDoc: DecodedRestQuotaDoc | null = null;

        try {
          params.onRequestCapture?.({
            url: getUrl,
            method: 'GET',
            phase: 'conflict_verify_get',
          });

          const verifyRes = await fetchFn(getUrl, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${params.idToken}`,
              Accept: 'application/json',
            },
          });

          if (verifyRes.status === 404) {
            afterDoc = null;
          } else if (!verifyRes.ok) {
            return failure(
              403,
              'QUOTA_PERMISSION_DENIED',
              classified.message,
              attemptedDayKey,
              totalAttempts,
              commitAttempts,
              rolloverRetries
            );
          } else {
            const verifyJson =
              (await verifyRes.json()) as Record<string, unknown>;

            afterDoc = decodeRestQuotaDoc(verifyJson);
          }
        } catch {
          return failure(
            503,
            'QUOTA_STORE_UNAVAILABLE',
            'Quota conflict-verification GET failed closed.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (!afterDoc) {
          return failure(
            403,
            'QUOTA_PERMISSION_DENIED',
            classified.message,
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (!afterDoc.updateTime.trim()) {
          return failure(
            500,
            'QUOTA_STORE_CORRUPT_UPDATE_TIME',
            'Quota document missing updateTime during conflict verification.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (
          afterDoc.data.ownerId !== params.uid ||
          afterDoc.data.workspaceId !== params.uid ||
          afterDoc.data.dayKey !== attemptedDayKey
        ) {
          return failure(
            403,
            'QUOTA_PERMISSION_DENIED',
            'Quota ownership mismatch during conflict verification.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        const afterUsed = afterDoc.data.usedCount;
        const prevUsed = existingDoc?.data.usedCount ?? 0;

        if (
          !isValidUsedCount(afterUsed) ||
          (existingDoc !== null && !isValidUsedCount(prevUsed))
        ) {
          return failure(
            503,
            'QUOTA_STORE_UNAVAILABLE',
            'Corrupt usedCount during conflict verification.',
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        const stateAdvanced =
          existingDoc === null
            ? afterUsed >= 1
            : afterUsed > prevUsed &&
              afterDoc.updateTime !== existingDoc.updateTime;

        if (!stateAdvanced) {
          return failure(
            403,
            'QUOTA_PERMISSION_DENIED',
            classified.message,
            attemptedDayKey,
            totalAttempts,
            commitAttempts,
            rolloverRetries
          );
        }

        if (afterUsed >= STUDIO_DAILY_AI_LIMIT) {
          return {
            ...failure(
              429,
              'DAILY_AI_LIMIT_REACHED',
              `Daily AI generation limit of ${STUDIO_DAILY_AI_LIMIT} reached for ${attemptedDayKey} UTC.`,
              attemptedDayKey,
              totalAttempts,
              commitAttempts,
              rolloverRetries
            ),
            usedCount: afterUsed,
            remaining: 0,
          };
        }

        if (casAttempt < maxCasAttempts) {
          const jitter =
            baseBackoffMs > 0
              ? Math.floor(
                  Math.random() * (baseBackoffMs * casAttempt + 4)
                )
              : 0;

          if (jitter > 0) {
            await sleep(jitter);
          } else {
            prefetchedAfterConflict = afterDoc;
          }

          continue;
        }

        return failure(
          503,
          'QUOTA_CONTENTION_EXHAUSTED',
          `Quota reservation contention exceeded ${maxCasAttempts} CAS attempts.`,
          attemptedDayKey,
          totalAttempts,
          commitAttempts,
          rolloverRetries
        );
      }

      if (classified.kind === 'UNAUTHENTICATED') {
        return failure(
          401,
          'QUOTA_UNAUTHENTICATED',
          classified.message,
          attemptedDayKey,
          totalAttempts,
          commitAttempts,
          rolloverRetries
        );
      }

      if (classified.kind === 'INVALID_ARGUMENT') {
        return failure(
          500,
          'QUOTA_INVALID_ARGUMENT',
          classified.message,
          attemptedDayKey,
          totalAttempts,
          commitAttempts,
          rolloverRetries
        );
      }

      return failure(
        503,
        'QUOTA_STORE_UNAVAILABLE',
        classified.message,
        attemptedDayKey,
        totalAttempts,
        commitAttempts,
        rolloverRetries
      );
    }
  }
}

// ============================================================================
// Deterministic Safe Formula Evaluator & Studio Isolation Controller Harness
// ============================================================================

type FormulaToken =
  | { type: 'num'; value: number }
  | { type: 'ident'; name: string }
  | { type: 'op'; op: '+' | '-' | '*' | '/' }
  | { type: 'lparen' }
  | { type: 'rparen' };

const FORMULA_ALLOWED_CHARS = /^[A-Za-z0-9_+\-*/(). ]+$/;
const FORMULA_MAX_VALUE = 1e12;

export function evaluateSafeFormula(
  expression: string,
  inputs: Record<string, unknown>
): number {
  if (
    typeof expression !== 'string' ||
    expression.length === 0 ||
    expression.length > 256
  ) {
    throw new Error('FORMULA_INVALID_LENGTH');
  }

  if (!FORMULA_ALLOWED_CHARS.test(expression)) {
    throw new Error('FORMULA_DISALLOWED_CHARS');
  }

  const tokens: FormulaToken[] = [];
  let i = 0;

  while (i < expression.length) {
    const ch = expression[i];

    if (ch === ' ') {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;

      while (
        i < expression.length &&
        ((expression[i] >= '0' && expression[i] <= '9') ||
          expression[i] === '.')
      ) {
        if (expression[i] === '.') dotCount++;
        if (dotCount > 1) throw new Error('FORMULA_MALFORMED_NUMBER');

        numStr += expression[i];
        i++;
      }

      const parsed = Number(numStr);

      if (
        !Number.isFinite(parsed) ||
        Math.abs(parsed) > FORMULA_MAX_VALUE
      ) {
        throw new Error('FORMULA_NUMERIC_OVERFLOW');
      }

      tokens.push({ type: 'num', value: parsed });
      continue;
    }

    if (
      (ch >= 'A' && ch <= 'Z') ||
      (ch >= 'a' && ch <= 'z') ||
      ch === '_'
    ) {
      let ident = '';

      while (
        i < expression.length &&
        ((expression[i] >= 'A' && expression[i] <= 'Z') ||
          (expression[i] >= 'a' && expression[i] <= 'z') ||
          (expression[i] >= '0' && expression[i] <= '9') ||
          expression[i] === '_')
      ) {
        ident += expression[i];
        i++;
      }

      if (
        ident === '__proto__' ||
        ident === 'constructor' ||
        ident === 'prototype'
      ) {
        throw new Error('FORMULA_FORBIDDEN_IDENTIFIER');
      }

      tokens.push({ type: 'ident', name: ident });
      continue;
    }

    throw new Error('FORMULA_UNEXPECTED_CHAR');
  }

  if (tokens.length === 0 || tokens.length > 64) {
    throw new Error('FORMULA_TOKEN_LIMIT');
  }

  let pos = 0;
  let depth = 0;
  let nodeCount = 0;

  const bumpNode = (): void => {
    nodeCount++;

    if (nodeCount > 64) {
      throw new Error('FORMULA_AST_NODE_LIMIT');
    }
  };

  const validateResult = (value: number): number => {
    if (
      !Number.isFinite(value) ||
      Math.abs(value) > FORMULA_MAX_VALUE
    ) {
      throw new Error('FORMULA_NUMERIC_OVERFLOW');
    }

    return value;
  };

  const parseExpr = (): number => {
    let left = parseTerm();

    while (pos < tokens.length) {
      const tok = tokens[pos];

      if (
        tok.type === 'op' &&
        (tok.op === '+' || tok.op === '-')
      ) {
        pos++;
        bumpNode();

        const right = parseTerm();

        left = validateResult(
          tok.op === '+' ? left + right : left - right
        );
      } else {
        break;
      }
    }

    return left;
  };

  const parseTerm = (): number => {
    let left = parseFactor();

    while (pos < tokens.length) {
      const tok = tokens[pos];

      if (
        tok.type === 'op' &&
        (tok.op === '*' || tok.op === '/')
      ) {
        pos++;
        bumpNode();

        const right = parseFactor();

        if (tok.op === '/' && right === 0) {
          throw new Error('FORMULA_DIVISION_BY_ZERO');
        }

        left = validateResult(
          tok.op === '*' ? left * right : left / right
        );
      } else {
        break;
      }
    }

    return left;
  };

  const parseFactor = (): number => {
    if (pos >= tokens.length) {
      throw new Error('FORMULA_UNEXPECTED_EOF');
    }

    const tok = tokens[pos];

    if (
      tok.type === 'op' &&
      (tok.op === '-' || tok.op === '+')
    ) {
      pos++;
      bumpNode();

      const value = parseFactor();

      return validateResult(tok.op === '-' ? -value : value);
    }

    if (tok.type === 'num') {
      pos++;
      bumpNode();
      return tok.value;
    }

    if (tok.type === 'ident') {
      pos++;
      bumpNode();

      if (!Object.prototype.hasOwnProperty.call(inputs, tok.name)) {
        throw new Error(`FORMULA_UNKNOWN_REFERENCE:${tok.name}`);
      }

      const rawVal = inputs[tok.name];

      if (
        typeof rawVal !== 'number' ||
        !Number.isFinite(rawVal) ||
        Math.abs(rawVal) > FORMULA_MAX_VALUE
      ) {
        throw new Error(`FORMULA_INVALID_INPUT_TYPE:${tok.name}`);
      }

      return rawVal;
    }

    if (tok.type === 'lparen') {
      pos++;
      depth++;

      if (depth > 12) {
        throw new Error('FORMULA_MAX_DEPTH_EXCEEDED');
      }

      const value = parseExpr();

      if (pos >= tokens.length || tokens[pos].type !== 'rparen') {
        throw new Error('FORMULA_UNCLOSED_PAREN');
      }

      pos++;
      depth--;

      return value;
    }

    throw new Error('FORMULA_UNEXPECTED_TOKEN');
  };

  const result = parseExpr();

  if (pos !== tokens.length) {
    throw new Error('FORMULA_TRAILING_TOKENS');
  }

  return validateResult(Math.round(result * 10000) / 10000);
}

export interface SimulatedHttpResult<T = unknown> {
  status: number;
  body: T;
}

export async function executeGatedStudioAiAction(params: {
  action: 'generate' | 'refine';
  prompt: string;
  reserveQuota: () => Promise<QuotaReservationResult>;
  geminiStub: (prompt: string) => Promise<{ specJson: string }>;
}): Promise<SimulatedHttpResult> {
  const reservation = await params.reserveQuota();

  if (!reservation.ok) {
    return {
      status: reservation.status,
      body: {
        error: reservation.code,
        message: reservation.message,
        dailyLimit: reservation.dailyLimit,
        usedCount: reservation.usedCount ?? null,
        remaining: reservation.remaining ?? null,
        dayKey: reservation.dayKey,
      },
    };
  }

  try {
    const aiResult = await params.geminiStub(params.prompt);

    if (
      !aiResult ||
      typeof aiResult.specJson !== 'string' ||
      aiResult.specJson.length === 0
    ) {
      throw new Error('INVALID_AI_RESPONSE');
    }

    return {
      status: 200,
      body: {
        action: params.action,
        specJson: aiResult.specJson,
        quota: {
          dayKey: reservation.dayKey,
          usedCount: reservation.usedCount,
          dailyLimit: reservation.dailyLimit,
          remaining: reservation.remaining,
        },
      },
    };
  } catch {
    return {
      status: 502,
      body: {
        error: 'AI_GENERATION_FAILED',
        message: 'AI generation failed. Please try again later.',
        quota: {
          dayKey: reservation.dayKey,
          usedCount: reservation.usedCount,
          dailyLimit: reservation.dailyLimit,
          remaining: reservation.remaining,
        },
      },
    };
  }
}
