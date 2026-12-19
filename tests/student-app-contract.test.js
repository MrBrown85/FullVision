/**
 * The student app's contract (docs/api/student-app.json, OpenAPI 3.1) against what student-submit really answers.
 *
 * The iPhone app's calls are written from that file, so a key the function sends and the file lacks, or the other way
 * about, fails here. Each reply goes through the function's real handler with a stand-in database.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv from 'ajv';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { makeHandler } from '../supabase/functions/student-submit/handler.ts';
import { FAKE_KEY } from './helpers/card-key-fake.js';
import { packedMath } from './helpers/student-math.js';
import { openStudentPage } from './helpers/student-page-context.js';

const doc = JSON.parse(readFileSync(resolve(import.meta.dirname, '../docs/api/student-app.json'), 'utf8'));
const id = n => '7e570000-0000-4000-8000-' + String(n).padStart(12, '0');
const SESSION = 'a'.repeat(64);
const CLASSES = [{ enrollment_id: id(1), student: { first_name: 'Cece' }, course: { name: 'Science 8', block: 'B' } }];

/* The file's schemas, strict: an object that names its keys takes no other. The file itself says an app ignores a key
   it does not know; here one is a change to the contract nobody wrote down. */
const strict = v => {
  if (Array.isArray(v)) return v.map(strict);
  if (!v || typeof v !== 'object') return v;
  const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, strict(x)]));
  if ([out.type].flat().includes('object') && out.properties && typeof out.properties === 'object')
    out.additionalProperties = false;
  return out;
};
const ajv = new Ajv({ allErrors: true, unknownFormats: 'ignore' });
ajv.addSchema({ $id: 'doc', components: strict(doc.components) });
const check = (name, value) => {
  const ok = ajv.validate({ $ref: 'doc#/components/schemas/' + name }, value);
  expect(ok ? null : ajv.errorsText(ajv.errors, { separator: '\n' })).toBeNull();
};

let math;
let key;
let T;
beforeAll(async () => {
  math = await packedMath();
  key = await readCardKey(FAKE_KEY);
  T = openStudentPage().T;
});

// Asks the address the contract names, with a body its request schema takes.
async function ask(path, body, answer) {
  const op = doc.paths[path].post;
  const request = op.requestBody.content['application/json'].schema;
  if (request.$ref) check(request.$ref.split('/').pop(), body);
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'test-key',
    cardKey: key,
    log: () => {},
    math,
    db: { call: async () => JSON.parse(JSON.stringify(answer)) },
    store: { signDownloads: async paths => Object.fromEntries(paths.map(p => [p, 'https://files.example/' + p])) },
  });
  const res = await handle(
    new Request('https://x.supabase.co/functions/v1/student-submit' + path, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
}

// The sample class as a real one: uuids for its made-up ids.
function page(system, second) {
  const known = {};
  let n = 900;
  const text = JSON.stringify(T.demoPage(system, second ? 'demo-cece-hum' : undefined));
  return JSON.parse(text.replace(/"(demo-[^"]*)"/g, (_, v) => '"' + (known[v] = known[v] || id(++n)) + '"'));
}

describe('what student-submit answers is what the contract says', () => {
  it('card', async () => {
    const card = {
      ok: true,
      kind: 'card',
      student: { first_name: 'Cece' },
      course: { name: 'Science 8', block: 'B' },
      check: 'identity',
      also_password: false,
    };
    check('CardReply', (await ask('/card', { code: 'P3R8-WD4K' }, card)).body);
  });

  it('verify, with no browser origin, as an app sends it', async () => {
    const { body, status } = await ask(
      '/verify',
      { code: 'P3R8-WD4K', birthday: '2012-05-15' },
      { ok: true, new_session: true, expires_at: null, enrollment_id: id(1), classes: CLASSES },
    );
    expect(status).toBe(200);
    expect(body.session_token).toMatch(/^[0-9a-f]{64}$/);
    check('VerifyReply', body);
  });

  it('add-card joins the session, and done ends it', async () => {
    const { body } = await ask(
      '/add-card',
      { code: 'P3R8-WD4K', student_number: '1234567', session: SESSION },
      { ok: true, new_session: false, expires_at: null, enrollment_id: id(1), classes: CLASSES },
    );
    expect(body.session_token).toBeNull();
    check('VerifyReply', body);
    check('DoneReply', (await ask('/done', { session: SESSION }, { ok: true })).body);
  });

  for (const system of ['proficiency', 'both', 'letter']) {
    it(`page, both sample classes: ${system}`, async () => {
      for (const second of [false, true]) {
        const { body } = await ask('/page', { session: SESSION, enrollment_id: id(1), shape: 2 }, page(system, second));
        expect(body.results).toBeTruthy();
        check('PageReply', body);
      }
    });
  }

  it('seen and version', async () => {
    const sent = { session: SESSION, enrollment_id: id(1), assessment_ids: [id(2)] };
    check('SeenReply', (await ask('/seen', sent, { ok: true, seen: 1 })).body);
    check('VersionReply', (await ask('/version', {}, null)).body);
  });

  it('a handout: its pages, and its original when one was kept', async () => {
    const sent = { session: SESSION, enrollment_id: id(1), resource_id: id(3) };
    const pages = [2, 1].map(n => ({ page: n, path: `${id(4)}/handouts/${id(3)}/${n}.jpg` }));
    const { body } = await ask('/handout-links', sent, { ok: true, bucket: 'student-photos', pages });
    expect(body.pages.map(p => p.page)).toEqual([1, 2]);
    check('HandoutLinksReply', body);
    const file = {
      has_original: true,
      bucket: 'handout-files',
      path: `${id(4)}/${id(3)}.pdf`,
      bytes: 9,
      title: 'Guide',
    };
    const original = await ask('/handout-original', sent, { ok: true, ...file });
    expect(original.body.url).toMatch(/\.pdf$/);
    check('HandoutOriginalReply', original.body);
    check('HandoutOriginalReply', (await ask('/handout-original', sent, { ok: true, has_original: false })).body);
  });

  it('a refusal, with the tries left, and a malformed request', async () => {
    const wrong = { ok: false, error: 'wrong_identity', tries_left: 3 };
    const { body } = await ask('/verify', { code: 'P3R8-WD4K', birthday: '2012-05-15' }, wrong);
    expect(body).toEqual(wrong);
    check('Error', body);
    const bad = await ask('/seen', { session: SESSION, enrollment_id: id(1), assessment_ids: [] }, { ok: false });
    check('Error', bad.body);
  });

  // Apple's OpenAPI generator leaves out a key written as anyOf (or oneOf) with null and only warns: the Swift types
  // then have no `results` at all.
  it('a part that may be null says so in its own type', () => {
    const bad = [];
    const walk = (v, path) => {
      if (!v || typeof v !== 'object') return;
      if ([v.anyOf, v.oneOf].some(list => Array.isArray(list) && list.some(x => x.type === 'null'))) bad.push(path);
      Object.entries(v).forEach(([k, x]) => walk(x, path + '/' + k));
    };
    walk(doc, '');
    expect(bad).toEqual([]);
    expect(doc.components.schemas.Results.type).toEqual(['object', 'null']);
  });

  it('a key nobody wrote down fails', () => {
    expect(() => check('SeenReply', { ok: true, seen: 1, extra: 1 })).toThrow(/additional/);
  });
});
