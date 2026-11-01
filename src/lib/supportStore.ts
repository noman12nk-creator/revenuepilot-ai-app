import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  FirestoreErrorInfo,
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebase';

export type SupportCategory =
  | 'Account & Workspace'
  | 'Technical Issue'
  | 'AI Follow-Up & Briefings'
  | 'Billing & Subscriptions'
  | 'General Question';

export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  'Account & Workspace',
  'Technical Issue',
  'AI Follow-Up & Briefings',
  'Billing & Subscriptions',
  'General Question',
];

// Exact Cloud Firestore collection path synchronized with firebase-blueprint.json and deployed firestore.rules
export const SUPPORT_COLLECTION_NAME = 'supportRequests' as const;

// Verbatim validation bounds & patterns synchronized with firebase-blueprint.json and firestore.rules
export const SUPPORT_LIMITS = {
  idMin: 8,
  idMax: 128,
  nameMin: 1,
  nameMax: 120,
  emailMin: 5,
  emailMax: 160,
  subjectMin: 3,
  subjectMax: 160,
  messageMin: 10,
  messageMax: 4000,
  businessNameMax: 120,
  uidMax: 128,
  sourcePathMax: 120,
} as const;

export const SUPPORT_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const SUPPORT_EMAIL_REGEX =
  /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/;
export const SUPPORT_UID_REGEX = /^[a-zA-Z0-9_-]*$/;

export class SupportValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupportValidationError';
  }
}

export interface SubmitSupportRequestInput {
  name: string;
  email: string;
  category: SupportCategory;
  subject: string;
  message: string;
  businessName?: string;
  sourcePath?: string;
}

export interface SubmittedSupportTicket {
  id: string;
  name: string;
  email: string;
  category: SupportCategory;
  subject: string;
  businessName: string;
  isAuthenticated: boolean;
  submittedAtIso: string;
}

function generateSupportTicketId(): string {
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `RP-${yyyy}${mm}${dd}-${suffix}`;
}

function normalizeSupportCategory(value: string): SupportCategory {
  if ((SUPPORT_CATEGORIES as readonly string[]).includes(value)) {
    return value as SupportCategory;
  }
  return 'General Question';
}

export function validateSupportRequestInput(
  input: SubmitSupportRequestInput
): {
  name: string;
  email: string;
  category: SupportCategory;
  subject: string;
  message: string;
  businessName: string;
  sourcePath: string;
} {
  const name = input.name.trim().slice(0, SUPPORT_LIMITS.nameMax);
  if (name.length < SUPPORT_LIMITS.nameMin) {
    throw new SupportValidationError('Please enter your name.');
  }

  const email = input.email.trim().slice(0, SUPPORT_LIMITS.emailMax);
  if (
    email.length < SUPPORT_LIMITS.emailMin ||
    !SUPPORT_EMAIL_REGEX.test(email)
  ) {
    throw new SupportValidationError(
      'Please enter a valid email address so we can reply to your request.'
    );
  }

  const category = normalizeSupportCategory(input.category);

  const subject = input.subject.trim().slice(0, SUPPORT_LIMITS.subjectMax);
  if (subject.length < SUPPORT_LIMITS.subjectMin) {
    throw new SupportValidationError(
      `Please enter a brief subject (at least ${SUPPORT_LIMITS.subjectMin} characters).`
    );
  }

  const message = input.message.trim().slice(0, SUPPORT_LIMITS.messageMax);
  if (message.length < SUPPORT_LIMITS.messageMin) {
    throw new SupportValidationError(
      `Please include a short description of how we can help (at least ${SUPPORT_LIMITS.messageMin} characters).`
    );
  }

  const businessName = (input.businessName || '')
    .trim()
    .slice(0, SUPPORT_LIMITS.businessNameMax);

  const rawPath = (
    input.sourcePath ||
    (typeof window !== 'undefined' ? window.location.pathname : '/support')
  ).trim();
  const sourcePath = (rawPath || '/support').slice(
    0,
    SUPPORT_LIMITS.sourcePathMax
  );

  return {
    name,
    email,
    category,
    subject,
    message,
    businessName,
    sourcePath,
  };
}

export async function submitSupportRequest(
  input: SubmitSupportRequestInput
): Promise<SubmittedSupportTicket> {
  const validated = validateSupportRequestInput(input);
  const ticketId = generateSupportTicketId();

  if (
    ticketId.length < SUPPORT_LIMITS.idMin ||
    ticketId.length > SUPPORT_LIMITS.idMax ||
    !SUPPORT_ID_REGEX.test(ticketId)
  ) {
    throw new SupportValidationError(
      'Unable to generate a valid support reference ID. Please try again.'
    );
  }

  const activeUser = auth.currentUser;
  const hasValidSignedInUid = Boolean(
    activeUser &&
      activeUser.uid &&
      activeUser.uid.length >= 1 &&
      activeUser.uid.length <= SUPPORT_LIMITS.uidMax &&
      SUPPORT_UID_REGEX.test(activeUser.uid)
  );

  const isAuthenticated = hasValidSignedInUid;
  const submitterUid = hasValidSignedInUid && activeUser ? activeUser.uid : '';
  const supportPath = `${SUPPORT_COLLECTION_NAME}/${ticketId}`;

  const firestorePayload = {
    id: ticketId,
    name: validated.name,
    email: validated.email,
    category: validated.category,
    subject: validated.subject,
    message: validated.message,
    businessName: validated.businessName,
    submitterUid,
    isAuthenticated,
    status: 'open' as const,
    sourcePath: validated.sourcePath,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, SUPPORT_COLLECTION_NAME, ticketId), firestorePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, supportPath);
  }

  return {
    id: ticketId,
    name: validated.name,
    email: validated.email,
    category: validated.category,
    subject: validated.subject,
    businessName: validated.businessName,
    isAuthenticated,
    submittedAtIso: new Date().toISOString(),
  };
}

export function formatSupportSubmitError(error: unknown): string {
  if (error instanceof SupportValidationError) {
    return error.message;
  }

  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.includes('Quota exceeded')) {
        return 'Daily free Cloud Firestore quota reached. Your quota resets tomorrow.';
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'Support request could not pass cloud validation. Please verify your email format and message length and try again.';
      }
      if (parsed.error.includes('offline')) {
        return 'You appear to be offline. Please check your internet connection and try submitting again.';
      }
      return parsed.error;
    }
  } catch {
    // Non-JSON error message
  }

  if (raw.includes('Quota exceeded')) {
    return 'Daily free Cloud Firestore quota reached. Your quota resets tomorrow.';
  }
  return 'Unable to submit your support request right now. Please check your connection and try again.';
}
