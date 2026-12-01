/**
 * One push, as badge-push sends it (supabase/functions/badge-push/send.ts), with the library the function
 * pins: web-push 3.6.7 (package.json's devDependencies; index.ts imports npm:web-push@3.6.7).
 *
 * A stand-in phone (its own P-256 key and auth secret) and a stand-in push service (fetch) take the request.
 * The phone decrypts it by RFC 8291 written out here, not with the library, so this proves the push is
 * readable by the phone it was meant for and by nothing else; and the VAPID header (RFC 8292) is checked
 * against the public key. Then each push service answer maps to sent, gone or failed.
 */
import { createECDH, createHmac, createDecipheriv, createPublicKey, verify, randomBytes } from 'node:crypto';
import webpush from 'web-push';
import { describe, expect, it } from 'vitest';
import { makeSender, TTL_SECONDS, TOPIC } from '../supabase/functions/badge-push/send.ts';

const b64u = buf => Buffer.from(buf).toString('base64url');
const fromB64u = s => Buffer.from(s, 'base64url');

function phone() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    ecdh,
    auth,
    keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) },
  };
}

const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/* RFC 8291 and RFC 8188 (aes128gcm), one record, as the phone's browser reads it. */
function decrypt(device, body) {
  const salt = body.subarray(0, 16);
  const idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen);
  const cipher = body.subarray(21 + idlen);
  const secret = device.ecdh.computeSecret(asPublic);
  const uaPublic = device.ecdh.getPublicKey();
  const prkKey = hmac(device.auth, secret);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic, Buffer.from([1])]);
  const ikm = hmac(prkKey, keyInfo);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(cipher.subarray(cipher.length - 16));
  const plain = Buffer.concat([d.update(cipher.subarray(0, cipher.length - 16)), d.final()]);
  let end = plain.length - 1;
  while (end >= 0 && plain[end] === 0) end--;
  expect(plain[end]).toBe(2); // the last record's delimiter
  return plain.subarray(0, end).toString('utf8');
}

const vapid = (() => {
  const k = webpush.generateVAPIDKeys();
  return { subject: 'https://fullvision.ca', publicKey: k.publicKey, privateKey: k.privateKey };
})();

function service(status = 201) {
  const seen = [];
  const doFetch = async (url, init) => {
    seen.push({ url, init });
    if (status instanceof Error) throw status;
    return { status, body: { cancel: async () => {} } };
  };
  return { seen, doFetch };
}

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc:def';

describe('badge-push: one push', () => {
  it('is readable by the phone it was made for, and says only the number and the kind', async () => {
    const device = phone();
    const s = service();
    const send = makeSender(webpush, s.doFetch, vapid);
    const out = await send({ endpoint: ENDPOINT, ...device.keys }, JSON.stringify({ count: 4, kind: 'teacher' }));
    expect(out).toBe('sent');
    expect(s.seen).toHaveLength(1);
    const { url, init } = s.seen[0];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe('POST');
    expect(JSON.parse(decrypt(device, Buffer.from(init.body)))).toEqual({ count: 4, kind: 'teacher' });
    // Another phone's key cannot open it.
    expect(() => decrypt(phone(), Buffer.from(init.body))).toThrow();
  });

  it('asks the push service to keep it an hour, at normal urgency, under one topic that replaces the last', async () => {
    const device = phone();
    const s = service();
    await makeSender(webpush, s.doFetch, vapid)({ endpoint: ENDPOINT, ...device.keys }, '{"count":1,"kind":"teacher"}');
    const h = s.seen[0].init.headers;
    expect(h.TTL).toBe(String(TTL_SECONDS));
    expect(TTL_SECONDS).toBe(3600);
    expect(h.Urgency).toBe('normal');
    expect(h.Topic).toBe(TOPIC);
    expect(h['Content-Encoding']).toBe('aes128gcm');
    expect(Object.keys(h).map(k => k.toLowerCase())).not.toContain('content-length');
    expect(s.seen[0].init.signal).toBeInstanceOf(AbortSignal);
  });

  it('signs a VAPID header for the push service the phone uses, with the project key', async () => {
    const device = phone();
    const s = service();
    await makeSender(
      webpush,
      s.doFetch,
      vapid,
    )({ endpoint: 'https://web.push.apple.com/QGuQyavXutnMH', ...device.keys }, '{"count":2,"kind":"teacher"}');
    const auth = s.seen[0].init.headers.Authorization;
    const m = /^vapid t=([^,]+), k=([A-Za-z0-9_-]+)$/.exec(auth);
    expect(m).not.toBeNull();
    expect(m[2]).toBe(vapid.publicKey);
    const [head, body, sig] = m[1].split('.');
    expect(JSON.parse(fromB64u(head))).toEqual({ typ: 'JWT', alg: 'ES256' });
    const claims = JSON.parse(fromB64u(body));
    expect(claims.aud).toBe('https://web.push.apple.com');
    expect(claims.sub).toBe('https://fullvision.ca');
    expect(claims.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600);
    const raw = fromB64u(vapid.publicKey);
    const key = createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33)) },
      format: 'jwk',
    });
    expect(verify('sha256', Buffer.from(head + '.' + body), { key, dsaEncoding: 'ieee-p1363' }, fromB64u(sig))).toBe(
      true,
    );
  });

  it.each([
    [201, 'sent'],
    [200, 'sent'],
    [202, 'sent'],
    [404, 'gone'],
    [410, 'gone'],
    [400, 'failed'],
    [403, 'failed'],
    [413, 'failed'],
    [429, 'failed'],
    [500, 'failed'],
    [503, 'failed'],
  ])('a push service answer of %i is %s', async (status, want) => {
    const s = service(status);
    expect(await makeSender(webpush, s.doFetch, vapid)({ endpoint: ENDPOINT, ...phone().keys }, '{}')).toBe(want);
  });

  it('a network error or a time-out is failed', async () => {
    const s = service(new Error('timed out'));
    expect(await makeSender(webpush, s.doFetch, vapid)({ endpoint: ENDPOINT, ...phone().keys }, '{}')).toBe('failed');
  });

  it('a phone key the library cannot use is failed, and nothing is posted', async () => {
    const s = service();
    const out = await makeSender(
      webpush,
      s.doFetch,
      vapid,
    )({ endpoint: ENDPOINT, p256dh: 'B' + 'x'.repeat(86), auth: 'a'.repeat(22) }, '{}');
    expect(out).toBe('failed');
    expect(s.seen).toEqual([]);
  });

  it('the library is the pinned version', async () => {
    const { readFileSync } = await import('node:fs');
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(pkg.devDependencies['web-push']).toBe('3.6.7');
    const index = readFileSync(new URL('../supabase/functions/badge-push/index.ts', import.meta.url), 'utf8');
    expect(index).toContain("from 'npm:web-push@3.6.7'");
  });
});
