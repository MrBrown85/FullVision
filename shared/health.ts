// @ts-check
/* shared/health.ts — the owner's page, fullvision.ca/health (health.html).
 *
 * Three questions, each answered live when the page opens and every ten
 * minutes while it stays open:
 *   Release: is main safe to release, what is on main and not yet live, and
 *     when was the last release. From GitHub's public data for the repository
 *     (no key): the newest merged pull request into production, the commits
 *     between production and main, and main's CI runs with their jobs.
 *   App health: main's browser tests, and a link to Sentry for errors (the
 *     page holds no Sentry key).
 *   Who uses it: counts across every class from fv_owner_health(), which
 *     answers only to the accounts in public.fv_owner
 *     (2026112603_owner_health.sql, git tag before-lean, 2026112604_owner_list_in_public.sql).
 * Text from GitHub goes into the page only as textContent. */
(function () {
  'use strict';

  /** A pull request as GitHub lists it (the fields read). */
  interface GhPull {
    number: number;
    merged_at: string | null;
  }
  /** A commit as GitHub lists it (the fields read). */
  interface GhCommit {
    commit: { message?: string; committer: { date: string } };
  }
  /** A workflow run (the fields read). */
  interface GhRun {
    id: number;
    status: string;
    head_sha: string;
    display_title?: string;
    html_url: string;
  }
  /** One job of a run (the fields read). */
  interface GhJob {
    name: string;
    conclusion: string | null;
  }
  /** What fv_owner_health() answers (the fields read). */
  interface OwnerHealth {
    teachers: number;
    teachers_with_students: number;
    teachers_opened_7d: number;
    classes: number;
    classes_opened_7d: number;
    students: number;
    weekly?: { week: string; pieces: number; teachers: number }[];
  }

  const REPO = 'MrBrown85/FullVision';
  const API = 'https://api.github.com/repos/' + REPO;
  const EVERY_MS = 10 * 60 * 1000;

  function $(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error('health.html has no #' + id);
    return el;
  }
  function setText(id: string, text: string) {
    $(id).textContent = text;
  }
  function num(n: number) {
    return Number(n).toLocaleString('en-CA');
  }
  function when(d: string | number | Date) {
    return new Date(d).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  /** @param d a YYYY-MM-DD week start */
  function day(d: string) {
    return new Date(d + 'T00:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }
  function el(tag: string, text: string, cls?: string) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  /**
   * A link that opens GitHub; only addresses on github.com become links.
   **/
  function link(href: string, text: string) {
    if (!/^https:\/\/github\.com\//.test(href)) return el('span', text);
    const a = el('a', text) as HTMLAnchorElement;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }
  function pill(id: string, text: string, tone: 'ok' | 'warn' | 'bad' | '') {
    const p = $(id);
    p.textContent = text;
    p.dataset.tone = tone;
  }
  /** One row of cells in a table body.*/
  function row(cells: Node[]) {
    const tr = document.createElement('tr');
    cells.forEach(function (c) {
      const td = document.createElement('td');
      td.appendChild(c);
      tr.appendChild(td);
    });
    return tr;
  }
  /**
   * A table body with one line of text across it.
   **/
  function tableNote(id: string, text: string) {
    const td = el('td', text, 'hl-note');
    td.setAttribute('colspan', '3');
    const tr = document.createElement('tr');
    tr.appendChild(td);
    $(id).replaceChildren(tr);
  }

  /* ── GitHub ─────────────────────────────────────────────────────── */

  async function gh<T = unknown>(path: string): Promise<T> {
    const res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
    if (res.ok) return res.json();
    const reset = Number(res.headers.get('x-ratelimit-reset') || 0);
    if (res.status === 403 || res.status === 429) {
      throw new Error(
        'GitHub’s limit for this hour is used up; ' +
          (reset ? 'it resets at ' + when(reset * 1000) + '.' : 'try again later.'),
      );
    }
    throw new Error('GitHub answered ' + res.status + '.');
  }

  /** The newest pull request merged into production. */
  async function lastRelease() {
    const prs = await gh<GhPull[]>('/pulls?base=production&state=closed&sort=updated&direction=desc&per_page=20');
    const merged = prs.filter(p => p.merged_at);
    merged.sort((a, b) => Date.parse(b.merged_at!) - Date.parse(a.merged_at!));
    return merged[0] || null;
  }

  /** Each pull request on main and not on production, newest first, from the commit messages.*/
  function prsFrom(commits: GhCommit[]) {
    const out: { pr: number; title: string; at: string }[] = [];
    commits.forEach(function (c) {
      const lines = String(c.commit.message || '').split('\n');
      const merge = /^Merge pull request #(\d+)/.exec(lines[0]);
      const squash = /\(#(\d+)\)\s*$/.exec(lines[0]);
      if (!merge && !squash) return;
      const n = Number((merge || squash || [])[1]);
      const title = merge ? lines.slice(1).join(' ').trim() : lines[0].replace(/\s*\(#\d+\)\s*$/, '');
      if (!out.some(p => p.pr === n)) out.push({ pr: n, title: title || lines[0], at: c.commit.committer.date });
    });
    return out.reverse();
  }

  /** What the newest runs on main say of the browser tests, newest first, down to the first run whose
      browser tests all finished (and at most three looked into: GitHub allows 60 calls an hour without a key). */
  async function mainRuns() {
    const data = await gh<{ workflow_runs?: GhRun[] }>('/actions/workflows/ci.yml/runs?branch=main&per_page=8');
    const out: { sha: string; title: string; url: string; result: string }[] = [];
    let looked = 0;
    for (const run of data.workflow_runs || []) {
      const item = {
        sha: String(run.head_sha).slice(0, 8),
        title: String(run.display_title || ''),
        url: run.html_url,
        result: 'Running',
      };
      if (run.status === 'completed') {
        if (looked === 3) break;
        looked++;
        item.result = await e2eResult(run.id);
      }
      out.push(item);
      if (item.result === 'Passed' || item.result === 'Failed') break;
    }
    return out;
  }

  /** Passed only when every browser-test job passed (the count is whatever the matrix lists).*/
  async function e2eResult(runId: number) {
    const jobs = (await gh<{ jobs?: GhJob[] }>('/actions/runs/' + runId + '/jobs?per_page=50')).jobs || [];
    const e2e = jobs.filter(j => /^e2e \(\d+\)$/.test(j.name)).map(j => j.conclusion);
    if (!e2e.length || e2e.every((c: string | null) => c === 'skipped')) return 'Not run';
    if (e2e.includes('failure')) return 'Failed';
    if (e2e.every((c: string | null) => c === 'success')) return 'Passed';
    return 'Cut short';
  }

  /* ── Drawing ────────────────────────────────────────────────────── */

  function drawRelease(release: GhPull | null, waiting: { pr: number; title: string; at: string }[]) {
    setText('hl-last', release ? 'PR ' + release.number : 'None');
    setText('hl-last-sub', release ? 'Merged ' + when(release.merged_at!) : '');
    setText('hl-waiting', num(waiting.length));
    setText(
      'hl-waiting-sub',
      waiting.length === 1 ? 'pull request merged since then' : 'pull requests merged since then',
    );
    if (!waiting.length) return tableNote('hl-unreleased', 'Nothing waits: main is what is live.');
    $('hl-unreleased').replaceChildren(
      ...waiting.map(p =>
        row([
          link('https://github.com/' + REPO + '/pull/' + p.pr, '#' + p.pr),
          el('span', p.title),
          el('span', when(p.at)),
        ]),
      ),
    );
  }

  function drawRuns(runs: { sha: string; title: string; url: string; result: string }[]) {
    if (!runs.length) return tableNote('hl-runs', 'No runs on main yet.');
    $('hl-runs').replaceChildren(
      ...runs.map(function (r) {
        const p = el('span', r.result, 'hl-pill');
        p.dataset.tone = r.result === 'Passed' ? 'ok' : r.result === 'Failed' ? 'bad' : 'warn';
        return row([link(r.url, r.sha), el('span', r.title), p]);
      }),
    );
  }

  /**
   * Safe when the newest run on main finished all its browser tests and passed.
   **/
  function drawReady(runs: { result: string }[], waiting: number) {
    const full = runs.findIndex(r => r.result === 'Passed' || r.result === 'Failed');
    if (!waiting) {
      pill('hl-ready', 'Nothing to Release', 'ok');
      return setText('hl-ready-why', 'Main and the live site are the same.');
    }
    if (full < 0) {
      pill('hl-ready', 'Wait', 'warn');
      return setText('hl-ready-why', 'No run on main has finished its browser tests yet.');
    }
    if (runs[full].result === 'Failed') {
      pill('hl-ready', 'Not Yet', 'bad');
      return setText('hl-ready-why', 'The newest complete run of the browser tests failed.');
    }
    if (full === 0) {
      pill('hl-ready', 'Yes', 'ok');
      return setText('hl-ready-why', 'The newest run on main passed every browser test.');
    }
    pill('hl-ready', 'Wait for Tests', 'warn');
    setText(
      'hl-ready-why',
      'An earlier run passed; ' +
        full +
        ' newer ' +
        (full === 1 ? 'run is' : 'runs are') +
        ' still testing or cut short.',
    );
  }

  /** @param u what fv_owner_health() answered */
  function drawUsage(u: OwnerHealth) {
    setText('hl-teachers', num(u.teachers_with_students));
    setText('hl-accounts', num(u.teachers) + ' accounts in all');
    setText('hl-opened', num(u.teachers_opened_7d));
    setText('hl-opened-sub', 'teachers; ' + num(u.classes_opened_7d) + ' classes');
    setText('hl-classes', num(u.classes));
    setText('hl-students', num(u.students));
    const weeks = Array.isArray(u.weekly) ? u.weekly : [];
    const top = Math.max(1, ...weeks.map(w => Number(w.pieces)));
    $('hl-weekly').replaceChildren(
      ...weeks.map(function (w) {
        const bar = el('div', '', 'hl-bar');
        bar.title = 'Week of ' + day(w.week) + ': ' + num(w.pieces) + ' pieces, ' + w.teachers + ' teachers';
        const fill = el('span', '');
        fill.style.height = Math.round((Number(w.pieces) / top) * 120) + 'px';
        bar.append(el('b', num(w.pieces)), fill, el('span', day(w.week)));
        return bar;
      }),
    );
    const last = weeks[weeks.length - 1];
    $('hl-weekly').setAttribute(
      'aria-label',
      'Student work assessed each week for ten weeks; this week ' + (last ? num(last.pieces) : '0') + ' pieces.',
    );
  }

  function drawLede(u: OwnerHealth | null, g: { waiting: number } | null) {
    const parts = [];
    if (g) parts.push(num(g.waiting) + (g.waiting === 1 ? ' change waits' : ' changes wait') + ' on main');
    if (u)
      parts.push(
        num(u.teachers_opened_7d) +
          ' of ' +
          num(u.teachers_with_students) +
          ' teachers with students opened a class this week',
      );
    setText('hl-lede', parts.length ? parts.join('; ') + '.' : 'Nothing could be loaded.');
  }

  /* ── Loading ────────────────────────────────────────────────────── */

  /** The usage counts, or null with the reason shown. */
  async function loadUsage() {
    const w = window;
    const sb = w.getSupabase ? w.getSupabase() : null;
    const session = sb ? (await sb.auth.getSession()).data.session : null;
    const gate = $('hl-gate');
    if (!sb || !session) {
      gate.hidden = false;
      setText(
        'hl-gate-text',
        'Sign in to FullVision to see who uses it. Release and test results below need no sign-in.',
      );
      return null;
    }
    const res = await sb.rpc('fv_owner_health');
    if (res.error) {
      gate.hidden = false;
      setText(
        'hl-gate-text',
        res.error.code === '42501'
          ? 'Usage counts are for the site owner’s account.'
          : 'Usage counts did not load: ' + res.error.message,
      );
      return null;
    }
    gate.hidden = true;
    return res.data as OwnerHealth | null;
  }

  /** The GitHub half: release and test results. */
  async function loadGitHub() {
    const [release, runs] = await Promise.all([lastRelease(), mainRuns()]);
    const waiting = prsFrom((await gh<{ commits?: GhCommit[] }>('/compare/production...main')).commits || []);
    drawRelease(release, waiting);
    drawRuns(runs);
    drawReady(runs, waiting.length);
    return { runs: runs, waiting: waiting.length };
  }

  async function load() {
    const button = $('hl-refresh') as HTMLButtonElement;
    button.disabled = true;
    const [ru, rg] = await Promise.allSettled([loadUsage(), loadGitHub()]);
    const u = ru.status === 'fulfilled' ? ru.value : null;
    if (u) drawUsage(u);
    if (ru.status === 'rejected') setText('hl-gate-text', 'Usage counts did not load.');
    const g = rg.status === 'fulfilled' ? rg.value : null;
    if (rg.status === 'rejected') {
      const why = String((rg.reason && rg.reason.message) || rg.reason);
      pill('hl-ready', 'Unknown', 'warn');
      setText('hl-ready-why', why);
      tableNote('hl-unreleased', why);
      tableNote('hl-runs', why);
    }
    drawLede(u, g);
    setText('hl-updated', 'Updated ' + when(Date.now()));
    button.disabled = false;
  }

  $('hl-refresh').addEventListener('click', load);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') load();
  });
  setInterval(function () {
    if (document.visibilityState === 'visible') load();
  }, EVERY_MS);
  load();
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
