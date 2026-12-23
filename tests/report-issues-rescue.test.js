/**
 * Printed copies the account never got are sent again when their class is listed (teacher/report-issues.ts, _rescue).
 * From One Report (Nov 2026) to Dec 23 the account refused every print's copy, so those copies are only on the computer
 * that printed them: an entry with no serverId, and its pages in IndexedDB.
 *
 * The account here is a stand-in for create_report_issue and list_report_issues that keeps their rules
 * (migrations/20261020_report_issue.sql): the class is the caller's, each student is in it, and a key asked twice
 * answers with the first copy. The real functions were run in migrations/local-test/sections/2026-12-23-report-issue-printed-at.md.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import '../teacher/report-issues.ts';

const CID = '11111111-1111-4111-8111-111111111111';
const ENR = n => '33333333-3333-4333-8333-00000000000' + n;
const PRINTED = ['2026-12-01T18:00:00.000Z', '2026-12-05T19:30:00.000Z', '2026-12-09T20:00:00.000Z'];
const TODAY = '2026-12-23T17:00:00.000Z';

const wait = ms => new Promise(done => setTimeout(done, ms));
let idb, account, real, tabs;

/** The account. `newArgument` is whether migration 2026122302 is live; `next` answers one create in another way. */
function makeAccount() {
  const a = { teacher: 'A', owner: { [CID]: 'A' }, students: [1, 2, 3].map(ENR), newArgument: true };
  Object.assign(a, { rows: [], keys: {}, sent: [], calls: [], next: [], online: true, atOnce: 0, most: 0 });
  const fail = (code, status = 400) => ({ data: null, error: { code, message: code }, status });
  const offline = () => ({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 });
  const create = p => {
    if ('p_made_ms_ago' in p && !a.newArgument) return fail('PGRST202', 404);
    const key = a.teacher + p.p_idempotency_key;
    if (a.keys[key]) return { data: a.keys[key], error: null };
    if (a.owner[p.p_course_id] !== a.teacher) return fail('P0002');
    if (p.p_students.some(s => !a.students.includes(s.enrollment_id))) return fail('22023');
    const row = {
      id: '77777777-7777-4777-8777-' + String(a.rows.length + 1).padStart(12, '0'),
      course_id: p.p_course_id,
      term: p.p_term,
      term_label: p.p_term_label,
      paper: p.p_paper,
      issued_at: new Date(Date.now() - (p.p_made_ms_ago || 0)).toISOString().replace('Z', '+00:00'),
      student_count: p.p_students.length,
      hashes: Object.fromEntries(p.p_students.map(s => [s.enrollment_id, s.hash])),
    };
    a.rows.push(row);
    a.sent.push(p);
    a.keys[key] = { id: row.id, issued_at: row.issued_at, student_count: row.student_count };
    return { data: a.keys[key], error: null };
  };
  a.client = {
    async rpc(name, p) {
      a.calls.push({ name, p });
      if (!a.online) return offline();
      if (name === 'list_report_issues') {
        if (a.owner[p.p_course_id] !== a.teacher) return fail('P0002');
        const rows = a.rows.filter(r => r.course_id === p.p_course_id);
        return { data: rows.sort((x, y) => y.issued_at.localeCompare(x.issued_at)), error: null };
      }
      if (name !== 'create_report_issue') return { data: null, error: null };
      a.most = Math.max(a.most, ++a.atOnce);
      await wait(40); // long enough for the next one to start, if it did not wait
      a.atOnce--;
      const how = a.next.shift();
      if (how === 'refuse form') return fail('23514');
      if (how === 'too large') return { data: null, error: { message: 'Payload too large' }, status: 413 };
      if (how === 'offline') return offline();
      const answer = create(p);
      return how === 'lose the answer' ? offline() : answer;
    },
  };
  return a;
}

const creates = () => account.calls.filter(c => c.name === 'create_report_issue');
/** Until no send is on its way and none has started since. */
const quiet = async () => {
  for (let still = 0; still < 4;) {
    await idb.settle();
    await wait(15);
    still = account.atOnce ? 0 : still + 1;
  }
};
/** Reports opens on the class: its copies are listed. */
async function openReports(tab = window.ReportIssues) {
  await tab.sync(CID);
  await quiet();
}
/** The same page in another tab, or after a reload: the module's own state is new, the browser's storage the same. */
async function anotherTab() {
  await import('../teacher/report-issues.ts?tab=' + ++tabs);
  return window.ReportIssues;
}
/** A print whose copy the account refused, as every print since One Report. */
async function print(when, over = {}) {
  vi.setSystemTime(new Date(when));
  account.next.push('refuse form');
  const made = await window.ReportIssues.issue({
    cid: CID,
    termId: 'term-2',
    termLabel: 'Term 2',
    paper: 'legal',
    form: { one: { parts: [] } },
    students: [1, 2].map(n => ({ sid: ENR(n), name: 'S' + n, sheets: n, html: `<p>${n} on ${when}</p>` })),
    ...over,
  });
  expect(made).toMatchObject({ stored: true, server: false });
  vi.setSystemTime(new Date(TODAY));
  account.calls.length = 0;
  return made.entry.id;
}
const entries = () => window.ReportIssues.list(CID);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  localStorage.clear();
  tabs = tabs || 0;
  idb = createFakeIndexedDB();
  account = makeAccount();
  real = { idb: globalThis.indexedDB, getSupabase, tab: window.ReportIssues };
  globalThis.indexedDB = idb.indexedDB;
  globalThis.getSupabase = () => account.client;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  globalThis.indexedDB = real.idb;
  globalThis.getSupabase = real.getSupabase;
  window.ReportIssues = real.tab;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a printed copy the account never got', () => {
  it('is sent when the class is listed, whole, and survives sign-out', async () => {
    const id = await print(PRINTED[0]);
    await openReports();
    expect(account.sent).toHaveLength(1);
    expect(account.sent[0]).toMatchObject({
      p_course_id: CID,
      p_term: 2,
      p_term_label: 'Term 2',
      p_paper: 'legal',
      p_students: [1, 2].map(n => {
        const html = `<p>${n} on ${PRINTED[0]}</p>`;
        return { enrollment_id: ENR(n), sheets: n, hash: window.ReportIssues.hash(html), html };
      }),
    });
    expect(entries()).toMatchObject([{ id, serverId: account.rows[0].id }]);
    // Sign-out clears the computer; the account lists the copy again, on the day it was printed.
    localStorage.clear();
    await openReports();
    expect(entries()).toMatchObject([{ serverId: account.rows[0].id, count: 2 }]);
    expect(Date.parse(entries()[0].issuedAt)).toBe(Date.parse(PRINTED[0]));
  });

  it('several are sent one at a time, oldest first, and the list reads the same before and after', async () => {
    for (const when of PRINTED) await print(when);
    const shown = () => entries().map(e => [e.id, e.termId, e.count, window.ReportIssues.label(e)]);
    const before = shown();
    await openReports();
    expect(shown()).toEqual(before);
    await openReports(); // and once the account lists them
    expect(shown()).toEqual(before);
    expect(account.rows.map(r => Date.parse(r.issued_at))).toEqual(PRINTED.map(Date.parse));
    expect(account.most).toBe(1);
    expect(entries().every(e => e.serverId)).toBe(true);
  });

  it('is not sent again once the account has it', async () => {
    await print(PRINTED[0]);
    await openReports();
    account.calls.length = 0;
    await openReports();
    expect(creates()).toEqual([]);
  });
});

describe('never twice', () => {
  it('a lost answer, then a reload: sent again under the same key, one copy', async () => {
    const id = await print(PRINTED[0]);
    account.next.push('lose the answer');
    await openReports();
    expect(entries()[0].serverId).toBeUndefined();
    account.rows[0].issued_at = TODAY; // as an account without the date would have it: only the key can tell
    const reloaded = await anotherTab();
    await openReports(reloaded);
    expect(creates()).toHaveLength(2);
    expect(creates()[0].p.p_idempotency_key).toBe(creates()[1].p.p_idempotency_key);
    expect(creates()[0].p.p_idempotency_key).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(account.rows).toHaveLength(1);
    expect(entries()).toMatchObject([{ id, serverId: account.rows[0].id }]);
  });

  it('two tabs at once: one copy, one line', async () => {
    await print(PRINTED[0]);
    const other = await anotherTab();
    await Promise.all([real.tab.sync(CID), other.sync(CID)]);
    await quiet();
    expect(account.rows).toHaveLength(1);
    expect(entries()).toHaveLength(1);
  });

  it('two prints of the same sheets are two copies, each with its own key', async () => {
    const students = [{ sid: ENR(1), name: 'S', sheets: 1, html: '<p>same</p>' }];
    await print(PRINTED[0], { students });
    await print(PRINTED[1], { students });
    await openReports();
    expect(account.rows).toHaveLength(2);
    expect(new Set(creates().map(c => c.p.p_idempotency_key)).size).toBe(2);
    await openReports();
    expect(entries()).toHaveLength(2);
  });

  it('a print that reached the account under a key nobody kept is matched, not sent again', async () => {
    const id = await print(PRINTED[0]);
    // An older build's print: the account made the row seconds later and its answer was lost.
    const { hashes } = entries()[0];
    const issued_at = new Date(Date.parse(PRINTED[0]) + 4000).toISOString();
    account.rows.push({ id: ENR(9), course_id: CID, term: 2, paper: 'legal', issued_at, student_count: 2, hashes });
    await openReports();
    expect(creates()).toEqual([]);
    expect(entries()).toMatchObject([{ id, serverId: ENR(9) }]);
  });
});

describe('never forever', () => {
  it('one the account refuses is tried once, marked, and stays on this computer; the rest still go', async () => {
    const refused = await print(PRINTED[0], { students: [{ sid: ENR(7), name: 'Gone', sheets: 1, html: '<p>7</p>' }] });
    const fine = await print(PRINTED[1]);
    await openReports();
    expect(creates()).toHaveLength(2);
    expect(entries().map(e => [e.id, !!e.serverId, !!e.refused])).toEqual([
      [fine, true, false],
      [refused, false, true],
    ]);
    account.calls.length = 0;
    await openReports(await anotherTab());
    expect(creates()).toEqual([]);
    expect((await window.ReportIssues.load(refused, CID)).students[0].html).toBe('<p>7</p>');
  });

  it('pages too large for the account count as refused', async () => {
    await print(PRINTED[0]);
    account.next.push('too large');
    await openReports();
    expect(entries()[0]).toMatchObject({ refused: true });
  });

  it('a failed network is tried again the next time', async () => {
    await print(PRINTED[0]);
    account.next.push('offline');
    await openReports();
    expect(entries()[0].refused).toBeUndefined();
    await openReports();
    expect(account.rows).toHaveLength(1);
    expect(entries()[0].serverId).toBe(account.rows[0].id);
  });

  it('a copy whose pages are gone from this computer is left alone', async () => {
    const id = await print(PRINTED[0]);
    await new Promise(done => (idb.indexedDB.deleteDatabase('fv-report-issues').onsuccess = done));
    await openReports();
    expect(creates()).toEqual([]);
    expect(entries()).toMatchObject([{ id }]);
    expect(entries()[0].refused).toBeUndefined();
  });
});

describe("never another teacher's, never Demo Mode's", () => {
  it('Teacher B on the same computer sends nothing of Teacher A, even with A’s list and pages still here', async () => {
    const id = await print(PRINTED[0]);
    account.teacher = 'B';
    await openReports();
    expect(creates()).toEqual([]);
    expect(entries()).toMatchObject([{ id }]);
    account.teacher = 'A';
    await openReports();
    expect(account.rows).toHaveLength(1);
  });

  it('a change of teacher between the list and the send: refused by the account, and A’s copy still goes later', async () => {
    await print(PRINTED[0]);
    await window.ReportIssues.sync(CID);
    account.teacher = 'B';
    await quiet();
    expect(creates()).toHaveLength(1);
    expect(account.rows).toEqual([]);
    account.teacher = 'A';
    await openReports();
    expect(account.rows).toHaveLength(1);
  });

  it('signing in as Teacher B clears A’s list from this computer', async () => {
    await print(PRINTED[0]);
    localStorage.setItem('gb-owner', 'A');
    _scopeLocalDataToTeacher('B');
    expect(entries()).toEqual([]);
  });

  it('Demo Mode sends nothing', async () => {
    await print(PRINTED[0]);
    vi.stubGlobal('isDemoMode', () => true);
    await openReports();
    vi.unstubAllGlobals();
    expect(account.calls).toEqual([]);
  });

  it('offline or signed out sends nothing', async () => {
    await print(PRINTED[0]);
    account.online = false;
    await openReports();
    globalThis.getSupabase = () => null;
    await openReports();
    expect(creates()).toEqual([]);
    expect(entries()).toHaveLength(1);
  });
});

describe('the printed date, and a list read meanwhile', () => {
  it('the account is told how long ago it was printed; a print of its own takes the account’s time', async () => {
    await print(PRINTED[1]);
    await openReports();
    expect(creates()[0].p.p_made_ms_ago).toBe(Date.parse(TODAY) - Date.parse(PRINTED[1]));
    account.calls.length = 0;
    await window.ReportIssues.issue({ cid: CID, termId: 'term-1', students: [{ sid: ENR(1), sheets: 1, html: 'x' }] });
    expect(creates()).toHaveLength(1);
    expect('p_made_ms_ago' in creates()[0].p).toBe(false);
  });

  it('before migration 2026122302 the copy still goes, without its date, and this computer keeps the date', async () => {
    account.newArgument = false;
    await print(PRINTED[1]);
    const missing = vi.spyOn(console, 'error').mockImplementation(() => {});
    await openReports();
    expect(creates().map(c => 'p_made_ms_ago' in c.p)).toEqual([true, false]);
    expect(creates()[0].p.p_idempotency_key).toBe(creates()[1].p.p_idempotency_key);
    expect(missing).not.toHaveBeenCalled();
    await openReports();
    expect(account.rows).toHaveLength(1);
    expect(entries()).toMatchObject([{ issuedAt: PRINTED[1], serverId: account.rows[0].id }]);
  });

  it('a list asked for before the copy landed does not drop it as deleted', async () => {
    const id = await print(PRINTED[0]);
    const rpc = account.client.rpc;
    let answer;
    account.client.rpc = async (name, p) => {
      const res = await rpc(name, p);
      if (name === 'list_report_issues' && !answer) await new Promise(r => (answer = r));
      return res;
    };
    const late = window.ReportIssues.sync(CID);
    await quiet();
    await openReports(); // sends it
    expect(entries()[0].serverId).toBeTruthy();
    answer();
    await late;
    await quiet();
    expect(entries()).toMatchObject([{ id, serverId: account.rows[0].id }]);
    expect(await window.ReportIssues.load(id, CID)).toBeTruthy();
  });
});
