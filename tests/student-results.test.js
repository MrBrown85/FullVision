/**
 * A student's results worked out on the server (supabase/functions/student-submit/results.ts;
 * docs/plans/student-results-on-server-design.md).
 *
 * `shape: 2` on `page` and `feedback`, through the function's real handler with a stand-in database and the packed
 * grade math (tests/helpers/student-math.js). The classes are Demo Mode's, sent as a real class is. What the server
 * sends must be what the student's own device works out from the same reply, one student's must never reach another,
 * and the reply a page already open gets must not change.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { makeHandler } from '../supabase/functions/student-submit/handler.ts';
import { pageResults } from '../supabase/functions/student-submit/results.ts';
import { sha256 } from './helpers/session-hash.js';
import { appSource } from './helpers/app-source.js';
import { packedMath } from './helpers/student-math.js';
import { openStudentPage } from './helpers/student-page-context.js';

const ROOT = resolve(import.meta.dirname, '..');
const copy = v => JSON.parse(JSON.stringify(v));
const id = n => '7e570000-0000-4000-8000-' + String(n).padStart(12, '0');
const SYSTEMS = ['proficiency', 'both', 'letter'];

// Demo Mode's made-up ids as the uuids a real class has.
function realIds(reply) {
  const known = {};
  let n = 900;
  const swap = v => (known[v] = known[v] || id(++n));
  const walk = v => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [/^demo-/.test(k) ? swap(k) : k, walk(x)]));
    }
    return typeof v === 'string' && /^demo-/.test(v) ? swap(v) : v;
  };
  return walk(copy(reply));
}

let math;
let device; // a student's own browser
let demo; // (system, second class?) → the database's `page` reply
beforeAll(async () => {
  math = await packedMath();
  device = openStudentPage();
  for (const f of ['shared/constants.ts', 'shared/calc.ts', 'shared/student-view.ts']) {
    vm.runInContext('{' + appSource(resolve(ROOT, f)) + '\n}', device.ctx, { filename: f });
  }
  demo = (system, second) => realIds(device.T.demoPage(system, second ? 'demo-cece-hum' : undefined));
});

// What the device works out from a reply: StudentView's whole view.
function onDevice(page, feedback) {
  device.ctx.__page = copy(page);
  device.ctx.__feedback = feedback ? copy(feedback) : null;
  return JSON.parse(
    device.run(
      'StudentData.use(StudentData.fromServer(__page));' +
        'JSON.stringify(StudentView.fromPage(__page, StudentData.page(), null, __feedback, null))',
    ),
  );
}

/* The function, with a stand-in database: `answers` by SQL function, each a reply or (params) → reply. */
function server(answers, over) {
  const calls = [];
  const logs = [];
  const reports = [];
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'test-key',
    log: entry => logs.push(entry),
    report: fault => reports.push(fault),
    math,
    db: {
      async call(sql, params) {
        const fn = /^select student_submit\.(\w+)\(/.exec(sql)[1];
        calls.push(fn);
        const a = answers[fn];
        return copy(typeof a === 'function' ? await a(params) : a);
      },
    },
    ...over,
  });
  const send = async (body, path = '') => {
    const res = await handle(
      new Request('https://x.supabase.co/functions/v1/student-submit' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://fullvision.ca' },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, text: await res.text() };
  };
  const ask = async (body, path) => JSON.parse((await send(body, path)).text);
  return { calls, logs, reports, send, ask };
}

const SESSION = 'a'.repeat(64);
const PAGE = { route: 'page', session: SESSION, enrollment_id: id(1) };
const FEEDBACK = { route: 'feedback', session: SESSION, enrollment_id: id(1) };

describe('results on the page', () => {
  for (const system of SYSTEMS) {
    for (const second of [false, true]) {
      it(`are the device's own: ${system}, ${second ? 'the second class' : 'the first class'}`, async () => {
        const s = server({ page: demo(system, second) });
        const { results, shape, ...reply } = await s.ask({ ...PAGE, shape: 2 });
        const want = onDevice(reply);
        expect(reply.course.name === demo(system).course.name).toBe(!second);
        expect(shape).toBe(2);
        expect(results.math).toBe(math.FINGERPRINT);
        expect(Object.keys(results.pieces)).toHaveLength(want.work.length);
        for (const p of want.work) {
          const got = results.pieces[p.id];
          expect(got).toEqual(Object.fromEntries(Object.keys(got).map(k => [k, p[k]])));
          expect(got).toMatchObject({ kind: p.kind, result: p.result, comment: p.comment });
        }
        // Some of it came back, or the test says nothing.
        expect(want.work.some(p => p.result.text)).toBe(true);
        if (want.learning) {
          const byId = { ...want.learning };
          byId.work = byId.work.map(p => p.id);
          byId.missing = byId.missing.map(p => p.id);
          expect(results.learning).toEqual(byId);
        } else {
          expect(results.learning).toBeNull();
        }
        expect(s.reports).toEqual([]);
      });
    }
  }

  it('leave the reply as it was, and a request without shape 2 gets today’s answer, byte for byte', async () => {
    const answers = { page: demo('both') };
    const before = await server(answers, { math: null }).send(PAGE);
    expect((await server(answers).send(PAGE)).text).toBe(before.text);
    const { results, shape, ...rest } = await server(answers).ask({ ...PAGE, shape: 2 });
    expect([shape, !!results]).toEqual([2, true]);
    expect(JSON.stringify(rest)).toBe(before.text);
    // A function with no math, or a shape it does not know.
    expect((await server(answers, { math: null }).send({ ...PAGE, shape: 2 })).text).toBe(before.text);
    expect((await server(answers).send({ ...PAGE, shape: 3 })).text).toBe(before.text);
  });

  it('are not added to a refusal', async () => {
    const s = server({ page: { ok: false, error: 'signed_out' } });
    expect(await s.ask({ ...PAGE, shape: 2 })).toEqual({ ok: false, error: 'signed_out' });
  });

  it('hold nothing of a grade that was never returned', async () => {
    const page = demo('both');
    const back = page.assessments.find(a => a.returned_at && a.grade);
    Object.assign(back, { returned_at: null, grade: { ...back.grade, comment: 'DRAFT-SECRET' } });
    const { text } = await server({ page }).send({ ...PAGE, shape: 2 });
    expect(text).not.toContain('DRAFT-SECRET');
    expect(JSON.parse(text).results.pieces[back.id].result).toEqual({ kind: 'none', text: '', word: '' });
  });
});

describe('the packed math', () => {
  // student-view.ts asks `window.RubricScale &&` and skips six-point rubrics without a word when it is not there.
  it('has every optional part that the student page has: none is skipped without a word', () => {
    const asked = new Set();
    for (const f of ['shared/student-view.ts', 'shared/calc.ts', 'shared/constants.ts', 's/student-data.ts']) {
      const code = readFileSync(resolve(ROOT, f), 'utf8');
      for (const m of code.matchAll(/\bwindow\.([A-Z]\w+)|\btypeof ([A-Z]\w+)/g)) asked.add(m[1] || m[2]);
    }
    expect(asked).toContain('RubricScale');
    // The page as a student opens it, without the files this test adds above.
    const page = openStudentPage();
    const onPage = [...asked].filter(n => page.run(`typeof ${n} !== 'undefined'`));
    expect(onPage).toContain('RubricScale');
    expect(onPage.filter(n => !vm.runInContext(`typeof ${n} !== 'undefined'`, math.ctx))).toEqual([]);
  });
});

describe('one student at a time', () => {
  it('many requests at once, the database answering in any order: each gets its own', async () => {
    const pages = {};
    for (let n = 0; n < 6; n++) {
      const p = demo(SYSTEMS[n % 3], n >= 3);
      p.student = { enrollment_id: id(10 + n), first_name: 'Student ' + n };
      pages[id(10 + n)] = p;
    }
    const s = server({
      page: async ([, e]) => {
        await new Promise(done => setTimeout(done, Math.random() * 4));
        return pages[e];
      },
    });
    const alone = {};
    for (const e of Object.keys(pages)) alone[e] = (await s.send({ ...PAGE, enrollment_id: e, shape: 2 })).text;
    expect(new Set(Object.values(alone)).size).toBe(6);
    const asked = Array.from({ length: 300 }, (_, i) => id(10 + (i % 6)));
    const got = await Promise.all(asked.map(e => s.send({ ...PAGE, enrollment_id: e, shape: 2 })));
    got.forEach((r, i) => expect(r.text === alone[asked[i]]).toBe(true));
  });

  it('the student is out again when the results are in, and when the math fails', () => {
    const page = demo('both');
    expect(pageResults(math, page)).not.toHaveProperty('then');
    expect(math.StudentData.page()).toBeNull();
    const broken = {
      ...math,
      StudentView: {
        fromPage() {
          expect(math.StudentData.page()).not.toBeNull();
          throw new Error('no');
        },
      },
    };
    expect(() => pageResults(broken, page)).toThrow('no');
    expect(math.StudentData.page()).toBeNull();
  });

  it('results.ts never waits: no async, await, promise or timer in its code', () => {
    const code = readFileSync(resolve(ROOT, 'supabase/functions/student-submit/results.ts'), 'utf8').replace(
      /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
      '',
    );
    expect(code).toContain('math.StudentData.use(null)');
    expect(code).not.toMatch(/\basync\b|\bawait\b|Promise|\.then\(|setTimeout|queueMicrotask|\byield\b/);
  });
});

describe('when the math fails', () => {
  const broken = () => ({
    ...math,
    StudentView: {
      fromPage() {
        throw new TypeError('Cece got 3');
      },
    },
  });

  it('the page still opens, its results are null, and the fault is reported with nothing of the student', async () => {
    const answers = { page: demo('both') };
    const s = server(answers, { math: broken() });
    const { results, shape, ...rest } = await s.ask({ ...PAGE, shape: 2 });
    expect([shape, results]).toEqual([2, null]);
    expect(rest).toEqual(await server(answers).ask(PAGE));
    expect(s.reports).toHaveLength(1);
    expect(s.reports[0]).toMatchObject({ route: 'page', outcome: 'results' });
    expect(JSON.stringify(s.logs)).not.toMatch(/Cece|got 3/);
  });

  it('My Learning on, and not worked out, is a failure and never "off"', async () => {
    const real = math.StudentView;
    const s = server(
      { page: demo('both') },
      { math: { ...math, StudentView: { fromPage: (...a) => ({ ...real.fromPage(...a), learning: null }) } } },
    );
    expect((await s.ask({ ...PAGE, shape: 2 })).results).toBeNull();
    expect(s.reports).toHaveLength(1);
  });
});

describe('a revision’s Before and After', () => {
  // A returned piece of Demo Mode's class whose result was lower the first time.
  function revised(state) {
    const page = demo('both');
    const piece = page.assessments.find(
      a => a.returned_at && a.grade && !a.rubric_id && a.score_mode === 'proficiency' && a.tag_ids.length,
    );
    const first = copy(piece.grade);
    for (const t of Object.values(first.tags)) Object.assign(t, { value: 1, modifier: 0 });
    const feedback = {
      ok: true,
      v: 1,
      reflect_on_feedback: false,
      show_my_learning: true,
      assessments: [
        {
          id: piece.id,
          marks: null,
          revision: { state, what_to_fix: 'Add evidence', criterion_ids: [], first_grade: first },
          reflection: null,
        },
      ],
      last_plan: null,
    };
    return { page, piece, feedback };
  }

  it('is the device’s own', async () => {
    const { page, piece, feedback } = revised('returned');
    const s = server({ page, feedback });
    const { results, ...reply } = await s.ask({ ...FEEDBACK, shape: 2 });
    const want = onDevice(page, reply).work.find(p => p.id === piece.id).revision.before;
    expect(want.result.text).toBeTruthy();
    expect(results).toEqual({ math: math.FINGERPRINT, before: { [piece.id]: want } });
    expect(s.calls).toEqual(['feedback', 'page']);
  });

  it('asks for the page only when a returned revision is in the reply', async () => {
    const { page, feedback } = revised('sent');
    const s = server({ page, feedback });
    expect((await s.ask({ ...FEEDBACK, shape: 2 })).results).toEqual({ math: math.FINGERPRINT, before: {} });
    const plain = server({ page, feedback: revised('returned').feedback });
    expect(await plain.ask(FEEDBACK)).not.toHaveProperty('results');
    expect([s.calls, plain.calls]).toEqual([['feedback'], ['feedback']]);
  });

  it('with no page to work from: the feedback still arrives, with null results', async () => {
    const { feedback } = revised('returned');
    const s = server({ page: { ok: false, error: 'closed' }, feedback });
    const { results, shape, ...reply } = await s.ask({ ...FEEDBACK, shape: 2 });
    expect([shape, results]).toEqual([2, null]);
    expect(reply).toEqual(await server({ feedback }).ask(FEEDBACK));
    expect(s.reports).toHaveLength(1);
  });
});

describe('the route in the address', () => {
  it('reads as the same route named in the body', async () => {
    const { route, ...body } = PAGE;
    const s = server({ page: demo('letter') });
    expect(await s.ask(body, '/' + route)).toEqual(await s.ask(PAGE));
    expect(await s.ask(PAGE, '/page')).toEqual(await s.ask(PAGE));
  });

  it('refuses two different routes, and one it does not know', async () => {
    const s = server({});
    expect((await s.send(PAGE, '/seen')).status).toBe(400);
    expect((await s.send({}, '/nothing')).status).toBe(400);
    expect(s.calls).toEqual([]);
  });

  it('version: the math’s fingerprint, and nothing asked of the database', async () => {
    const s = server({});
    expect(await s.ask({}, '/version')).toEqual({ ok: true, math: math.FINGERPRINT });
    expect(await server({}, { math: null }).ask({ route: 'version' })).toEqual({ ok: true, math: null });
    expect(s.calls).toEqual([]);
  });

  it('a session token in an addressed request reaches the database only as its hash', async () => {
    const seen = [];
    const s = server({ page: params => (seen.push(params[0]), demo('both')) });
    const { route, ...body } = PAGE;
    await s.ask({ ...body, shape: 2 }, '/' + route);
    expect(seen).toEqual([sha256(SESSION)]);
  });
});
