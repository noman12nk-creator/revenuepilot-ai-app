import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyPolarWebhook } from '../server/polarWebhook';

function signedHeaders(body: Buffer, secret: string, key: Buffer, timestamp = Math.floor(Date.now() / 1000).toString()) {
  const eventId = 'msg_test_123';
  const signature = createHmac('sha256', key)
    .update(Buffer.concat([Buffer.from(`${eventId}.${timestamp}.`, 'utf8'), body]))
    .digest('base64');
  return {
    'webhook-id': eventId,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  };
}

test('verifies a Polar legacy webhook secret', () => {
  const body = Buffer.from('{"type":"subscription.active"}');
  const secret = 'polar_whs_test-secret';
  const headers = signedHeaders(body, secret, Buffer.from(secret, 'utf8'));

  assert.deepEqual(verifyPolarWebhook(body, headers, secret), {
    valid: true,
    eventId: 'msg_test_123',
  });
});

test('verifies a Standard Webhooks base64 secret', () => {
  const body = Buffer.from('{"type":"subscription.updated"}');
  const key = Buffer.from('test-standard-webhook-key');
  const secret = `whsec_${key.toString('base64')}`;
  const headers = signedHeaders(body, secret, key);

  assert.equal(verifyPolarWebhook(body, headers, secret).valid, true);
});

test('rejects a modified webhook body', () => {
  const body = Buffer.from('{"type":"subscription.active"}');
  const secret = 'polar_whs_test-secret';
  const headers = signedHeaders(body, secret, Buffer.from(secret, 'utf8'));

  assert.equal(
    verifyPolarWebhook(Buffer.from('{"type":"subscription.revoked"}'), headers, secret).valid,
    false
  );
});

test('rejects stale webhook timestamps', () => {
  const body = Buffer.from('{"type":"subscription.active"}');
  const secret = 'polar_whs_test-secret';
  const oldTimestamp = (Math.floor(Date.now() / 1000) - 600).toString();
  const headers = signedHeaders(body, secret, Buffer.from(secret, 'utf8'), oldTimestamp);

  assert.equal(verifyPolarWebhook(body, headers, secret).valid, false);
});
