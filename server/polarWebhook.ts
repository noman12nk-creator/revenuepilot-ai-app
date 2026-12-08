import { createHmac, timingSafeEqual } from 'node:crypto';

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export function verifyPolarWebhook(
  rawBody: Buffer,
  headers: WebhookHeaders,
  secret: string
): { valid: boolean; eventId: string | null } {
  const eventId = headers['webhook-id'];
  const timestampHeader = headers['webhook-timestamp'];
  const signatureHeader = headers['webhook-signature'];
  if (
    typeof eventId !== 'string' ||
    typeof timestampHeader !== 'string' ||
    typeof signatureHeader !== 'string'
  ) {
    return { valid: false, eventId: null };
  }

  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return { valid: false, eventId };
  }

  const signedPayload = Buffer.concat([
    Buffer.from(`${eventId}.${timestampHeader}.`, 'utf8'),
    rawBody,
  ]);
  const suppliedSignatures = signatureHeader
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.split(',', 2))
    .filter(([version, signature]) => version === 'v1' && Boolean(signature))
    .map(([, signature]) => Buffer.from(signature, 'base64'));

  const keys = [Buffer.from(secret, 'utf8')];
  const secretPrefix = secret.startsWith('whsec_')
    ? 'whsec_'
    : secret.startsWith('polar_whs_')
      ? 'polar_whs_'
      : null;
  if (secretPrefix) {
    const decodedKey = Buffer.from(secret.slice(secretPrefix.length), 'base64');
    if (decodedKey.length > 0) keys.push(decodedKey);
  }

  for (const key of keys) {
    const expected = createHmac('sha256', key).update(signedPayload).digest();
    for (const supplied of suppliedSignatures) {
      if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) {
        return { valid: true, eventId };
      }
    }
  }
  return { valid: false, eventId };
}
