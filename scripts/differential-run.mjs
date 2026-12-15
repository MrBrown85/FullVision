#!/usr/bin/env node
/* global Grader, PageTransitionEvent, getActiveCourse, getAssessments, getScores, scoreTagIds, window -- page.evaluate code runs in the app page. */
/**
 * The differential run: proves two builds of FullVision behave the same for
 * a teacher. It drives build A and build B with the same seeded sequence of
 * teacher actions and, after every step, compares the device's saved copy,
 * the calls sent to the server and, every few steps, what the teacher and a
 * student see. It stops at the first difference.
 *
 *   node scripts/differential-run.mjs --a <dir or URL> --b <dir or URL>
 *        --seed <n> --steps <n> [--mode signed-in|demo|both]
 *        [--offline] [--two-tabs] [--screens-every <n>]
 *        [--must-reach <writer,writer,...>]
 *
 * A build is a repo checkout with dist/ built (npm run build:e2e), a built
 * site folder, or a URL serving one. See docs/differential-run.md.
 *
 * Exit code: 0 when nothing differed, 1 at the first difference, 2 when the
 * run could not be done, 3 when nothing differed but a --must-reach writer
 * was not called on both sides.
 */
import { chromium } from '@playwright/test';

// e2e/helpers.js is an ES module in a package without "type": "module", and
// Node says so once when it loads. The warning is about the repo, not the
// run, so it is dropped; the run's own modules load after this.
process.removeAllListeners('warning');
process.on('warning', w => {
  if (w.code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.warn(w);
});
const { tmpdir } = await import('node:os');
const { join } = await import('node:path');
const { ACTIONS } = await import('./differential/actions.mjs');
const { USAGE, parseArgs } = await import('./differential/args.mjs');
const { compareCalls, compareScreens, compareStorage, compareViews, outboxApart } =
  await import('./differential/compare.mjs');
const { firstUnlike } = await import('./differential/given.mjs');
const { makeRng } = await import('./differential/prng.mjs');
const { go, readIndexedDb, readScreens, readStorage, readView, takeLeftCalls, takeOwnCalls, tick } =
  await import('./differential/probe.mjs');
const { serve } = await import('./differential/serve.mjs');
const { ledgerLines, unreached } = await import('./differential/writers.mjs');
const { DRAIN_CHUNKS, PHONE, advance, bootTogether, newSession, reloadTab, startTab, tabsOf } =
  await import('./differential/session.mjs');

/* The run's own actions, beside the teacher actions in actions.mjs. */
const RELOAD = { kind: 'reload', weight: 1 };
/* Signed in, a Return the server refuses: the tab is reloaded first (so
   the device has only the server's word for its rows, as after any load),
   then one waiting draft is returned and the fake server says no. The
   outbox puts the row back to a draft and has the class read again. */
const RETURN_REFUSED = {
  kind: 'returnRefused',
  weight: 1,
  modes: ['signed-in'],
  pick(rng, view) {
    const waiting = view.assessments.filter(a => (view.drafts[a.id] || []).length);
    const a = rng.pick(waiting);
    return a ? { aid: a.id, sid: rng.pick(view.drafts[a.id]) } : null;
  },
};
const PHONE_ACTIONS = [
  { kind: 'phoneGrade', weight: 60 },
  { kind: 'phoneUndo', weight: 30 },
];

class Difference extends Error {
  constructor(step, action, lines) {
    super('difference');
    this.step = step;
    this.action = action;
    this.lines = lines;
  }
}

function describe(kind, args) {
  return kind + (args && Object.keys(args).length ? ' ' + JSON.stringify(args) : '');
}

/* Who the screens show, picked by name. */
function screenWho(view, mode) {
  const byName = name => view.students.find(s => s.name === name);
  const names =
    mode === 'demo'
      ? ['Sam Blackwood', 'Cece Adeyemi', 'Liam Chen']
      : ['Student3 L03', 'Student8 L08', 'Student12 L12'];
  const chosen = names.map(byName).filter(Boolean);
  while (chosen.length < 3 && view.students.length > chosen.length) {
    const next = view.students.find(s => !chosen.includes(s));
    if (!next) break;
    chosen.push(next);
  }
  const piece =
    view.assessments.find(a => a.rubricId && a.criteria.length) ||
    view.assessments.find(a => a.scoreMode !== 'points') ||
    view.assessments[0];
  return {
    grader: chosen[0] && piece ? [chosen[0].id, piece.id] : null,
    student: chosen[0] && chosen[0].id,
    preview: chosen.slice(1, 3).map(s => s.id),
  };
}

/* The run's fixed blocks, by step. In every stretch of up to 200 steps: a
   second tab open for a block (--two-tabs), the device offline for ten
   steps then back online with the outbox drained (--offline), and the
   phone app open for a block. Outside them one desktop tab does it all. */
function blocksFor(opts) {
  const c = Math.min(200, opts.steps);
  const at = f => Math.floor(f * c);
  return {
    cycle: c,
    tab2: opts.twoTabs ? [at(0.2), at(0.2) + Math.max(5, at(0.15))] : null,
    offline: opts.offline ? [at(0.5), at(0.5) + 10] : null,
    phone: [at(0.75), at(0.75) + Math.max(5, at(0.125))],
  };
}
const inBlock = (b, off) => !!b && off >= b[0] && off < b[1];

const STEP_LIMIT_MS = 30000;
const SCREENS_LIMIT_MS = 90000;

class StepTimeout extends Error {}

function withLimit(promise, ms, what) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, fail) => {
      timer = setTimeout(() => fail(new StepTimeout(what + ' took over ' + ms / 1000 + ' s')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function runMode(browser, urls, mode, opts) {
  const rng = makeRng(opts.seed * 2654435761 + (mode === 'demo' ? 17 : 0));
  const counts = { steps: 0, actions: {}, callNames: {}, keys: 0, calls: 0, screens: 0, records: 0 };
  const blocks = blocksFor(opts);
  const sides = [];
  for (const [label, url] of [
    ['A', urls.a],
    ['B', urls.b],
  ]) {
    const s = await newSession(browser, { url, mode, seed: opts.seed });
    s.label = label;
    sides.push(s);
  }
  const both = fn => Promise.all(sides.map(fn));
  let offline = false;
  try {
    await both(async s => {
      s.tab1 = await startTab(s, '/gradebook');
    });
    await bootTogether(sides, s => s.tab1);

    /* Set-up, the same in A and B: the gradebook on its Scores view and
       Reports on the Quick Report, so reading the screens later changes
       nothing that is saved. */
    await both(async s => {
      const p = s.tab1;
      const cid = await p.evaluate(() => getActiveCourse());
      await go(p, '/reports?course=' + cid);
      const tab = p.locator('[data-action="switchTab"]', { hasText: 'Progress Reports' });
      if (await tab.count()) await tab.click();
      await tick(p);
      const quick = p.locator('[data-action="progressMode"][data-mode="grade"]');
      if (await quick.count()) await quick.click();
      await tick(p);
      await go(p, '/gradebook?course=' + cid);
      const scores = p.locator('[data-action="setView"][data-mode="scores"]');
      if (await scores.count()) await scores.click();
      await advance(s);
    });

    const named = s =>
      [
        ['tab1', s.tab1],
        ['tab2', s.tab2],
        ['phone', s.phone],
      ].filter(([, p]) => p && !p.isClosed());

    /* The calls a session has sent since the last look, in a fixed order:
       those read off a tab before it closed or reloaded, those a page left
       as it went, then each open tab's. Each call is counted once. */
    const fresh = (s, out, tab, c) => {
      if (s.seenCalls.has(c.id)) return;
      s.seenCalls.add(c.id);
      out.push({ tab, name: c.name, params: c.params });
    };
    async function takeAll(s) {
      const open = named(s);
      const own = await Promise.all(open.map(([, p]) => takeOwnCalls(p)));
      const left = await takeLeftCalls(
        s.tab1,
        own.map(o => o.load),
      );
      const out = s.heldCalls.splice(0);
      left.forEach(c => fresh(s, out, 'a page that has gone', c));
      open.forEach(([name], i) => own[i].calls.forEach(c => fresh(s, out, name, c)));
      return out;
    }
    /* Before a tab closes or reloads: its calls so far, kept for the next
       comparison. */
    async function holdCalls(s, name) {
      const { calls } = await takeOwnCalls(s[name]);
      calls.forEach(c => fresh(s, s.heldCalls, name, c));
    }

    /* The run's check on itself (given.mjs): both builds were asked the
       same things in the same order since the last look. */
    function sameGiven() {
      const unlike = firstUnlike(sides[0].given, sides[1].given);
      sides.forEach(s => s.given.splice(0));
      if (!unlike) return;
      throw new Error(
        'The run asked build A and build B different things, which is its own fault and says nothing about the builds. ' +
          'What it asked, number ' +
          unlike.at +
          ' since the last comparison: A ' +
          unlike.a +
          ' | B ' +
          unlike.b,
      );
    }

    /* What the next action is picked from, read from both builds: a read
       can change what the app holds, so neither build is read alone. The
       two must be the same; A's is the one used. */
    async function viewOf(name) {
      const [va, vb] = await both(s => readView(s[name]));
      const lines = compareViews(va, vb);
      if (lines.length) throw new Difference(counts.steps, 'what the next action is picked from (' + name + ')', lines);
      return va;
    }

    /* A build's saved copy: localStorage, IndexedDB ('db/store key': text) and the outbox apart from both (NORMALISE). */
    async function readSaved(s) {
      const storage = await readStorage(s.tab1);
      const idb = await readIndexedDb(s.tab1);
      const records = Object.fromEntries(
        Object.entries(idb).flatMap(([store, rows]) => Object.entries(rows).map(([k, v]) => [store + ' ' + k, v])),
      );
      return outboxApart(storage, records);
    }

    async function compareNow(step, action, withScreens) {
      sameGiven();
      const lines = [];
      const [xa, xb] = await both(readSaved);
      lines.push(...compareStorage(xa.storage, xb.storage));
      lines.push(...compareStorage({ outbox: xa.outbox }, { outbox: xb.outbox }, 'the outbox:'));
      counts.keys += Object.keys(xa.storage).length;
      lines.push(...compareStorage(xa.records, xb.records, 'IndexedDB'));
      counts.records += Object.keys(xa.records).length;
      const [ca, cb] = await both(takeAll);
      lines.push(...compareCalls(ca, cb));
      counts.calls += ca.length;
      for (const c of ca) counts.callNames[c.name] = (counts.callNames[c.name] || 0) + 1;
      const [ea, eb] = sides.map(s => s.errors.splice(0));
      if (JSON.stringify(ea) !== JSON.stringify(eb))
        lines.push('page errors: A ' + JSON.stringify(ea) + ' | B ' + JSON.stringify(eb));
      if (!lines.length && withScreens) {
        const view = await viewOf('tab1');
        const who = screenWho(view, mode);
        const [xa, xb] = await withLimit(
          both(async s => {
            const out = await readScreens(s.tab1, view.cid, who);
            await go(s.tab1, '/gradebook?course=' + view.cid);
            await advance(s);
            return out;
          }),
          SCREENS_LIMIT_MS,
          'Reading the screens after step ' + step,
        );
        lines.push(...compareScreens(xa, xb));
        counts.screens += Object.keys(xa).length;
        // Reading the screens sends nothing and saves nothing; if it did, it shows here.
        const [ya, yb] = await both(readSaved);
        lines.push(...compareStorage(ya.storage, yb.storage));
        lines.push(...compareStorage({ outbox: ya.outbox }, { outbox: yb.outbox }, 'the outbox:'));
        const [ra, rb] = await both(takeAll);
        lines.push(...compareCalls(ra, rb));
      }
      if (lines.length) throw new Difference(step, action, lines);
    }

    await compareNow(0, 'set-up', true);
    // The students whose screens are read, for actions that want them.
    const startView = await viewOf('tab1');
    const firstWho = screenWho(startView, mode);
    const focus = [firstWho.student, ...firstWho.preview].filter(Boolean);

    async function setOffline(off) {
      offline = off;
      await both(async s => {
        await s.context.setOffline(off);
        await Promise.all(tabsOf(s).map(p => p.evaluate(off => (window.__e2eFailWrites = off), off)));
      });
    }

    /* Open or close a block's tab in A and B. Not a step: what it saved and
       sent is compared at once. */
    async function openExtra(name, path, viewport) {
      await both(async s => {
        s[name] = await startTab(s, path, viewport);
      });
      await bootTogether(sides, s => s[name], name === 'phone');
      await both(async s => {
        if (offline) await s[name].evaluate(() => (window.__e2eFailWrites = true));
        await advance(s);
      });
      await compareNow(counts.steps, 'opening ' + name, false);
    }
    async function closeExtra(name) {
      await both(async s => {
        // The app's beforeunload handler would keep the page open (a dialog
        // Playwright dismisses), so the tab is told it is going (pagehide:
        // the outbox lets go, a pending Undo commits) and then closed.
        await s[name].evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })));
        await advance(s);
        // What it sent up to now is read from the tab itself, before it goes.
        await holdCalls(s, name);
        await s[name].close();
        s.pages = s.pages.filter(p => p !== s[name]);
        s[name] = null;
        await advance(s);
      });
      await compareNow(counts.steps, 'closing ' + name, false);
    }

    async function reloadBoth() {
      await both(async s => {
        await holdCalls(s, 'tab1');
        await reloadTab(s, s.tab1);
      });
      await bootTogether(sides, s => s.tab1);
    }

    // The cells the last steps touched, newest first: actions go back to
    // them (a comment is cleared, a returned grade is changed).
    const recent = [];
    const inMode = a => !a.modes || a.modes.includes(mode);
    const teacherActions = ACTIONS.filter(inMode);
    const aloneActions = [RELOAD, RETURN_REFUSED].filter(inMode);
    for (let step = 1; step <= opts.steps; step++) {
      counts.steps = step;
      const off = (step - 1) % blocks.cycle;
      const wantTab2 = inBlock(blocks.tab2, off);
      const wantPhone = inBlock(blocks.phone, off);
      const wantOffline = inBlock(blocks.offline, off);
      if (wantTab2 && !sides[0].tab2) await openExtra('tab2', '/assignments');
      if (!wantTab2 && sides[0].tab2) await closeExtra('tab2');
      if (wantPhone && !sides[0].phone) await openExtra('phone', '/teacher-mobile/', PHONE);
      if (!wantPhone && sides[0].phone) await closeExtra('phone');
      if (wantOffline && !offline) await setOffline(true);

      const alone = !wantTab2 && !wantPhone && !wantOffline;
      const menu = [...teacherActions, ...(alone ? aloneActions : []), ...(wantPhone ? PHONE_ACTIONS : [])];
      let chosen = null;
      let args = null;
      let tabName = 'tab1';
      // Offline, the block's second and third steps are fixed: a piece is
      // made and graded, then a student is added and given a mark, so each
      // create waits in the outbox with writes behind it and is re-keyed
      // when the device is back online.
      const fixed =
        wantOffline && off === blocks.offline[0] + 1
          ? 'createPiece'
          : wantOffline && off === blocks.offline[0] + 2
            ? 'addStudent'
            : null;
      for (let tries = 0; tries < 50 && !chosen; tries++) {
        const act = fixed ? teacherActions.find(a => a.kind === fixed) : rng.weighted(menu);
        if (!alone && act.kind === 'switchClass') continue;
        tabName = wantTab2 && rng.chance(0.4) && !act.screen ? 'tab2' : 'tab1';
        if (act.kind.startsWith('phone')) {
          tabName = 'phone';
          args = phonePick(act.kind, rng, await viewOf('phone'));
        } else if (act.pick) {
          if (act === RETURN_REFUSED) tabName = 'tab1';
          args = act.pick(rng, await viewOf(tabName), { mode, focus, recent, forced: !!fixed });
          if (!args) continue;
        } else args = {};
        chosen = act;
      }
      if (!chosen) throw new Error('No action could be picked at step ' + step);
      let label = describe(chosen.kind, args) + (tabName !== 'tab1' ? ' (' + tabName + ')' : '');
      counts.actions[chosen.kind] = (counts.actions[chosen.kind] || 0) + 1;

      const t0 = Date.now();
      const doStep = async () => {
        let results;
        if (chosen.kind === 'reload') {
          await reloadBoth();
          results = ['ok', 'ok'];
        } else if (chosen.kind === 'returnRefused') {
          await reloadBoth();
          results = await both(s =>
            s.tab1.evaluate(args => {
              window.__diffRefuseReturns = 1;
              const out = Grader.returnGrades(getActiveCourse(), args.aid, args.sid);
              return 'returned ' + ((out && out.returned) || 0) + ', to be refused';
            }, args),
          );
        } else if (chosen.kind === 'phoneGrade' || chosen.kind === 'phoneUndo') {
          results = await both(s => phoneRun(s.phone, chosen.kind, args).catch(e => 'threw: ' + e.message));
        } else {
          results = await both(s =>
            chosen.run(s[tabName], args, { mode }).catch(e => 'threw: ' + String(e.message).split('\n')[0]),
          );
        }
        if (JSON.stringify(results[0]) !== JSON.stringify(results[1])) {
          throw new Difference(step, label, [
            'the action answered differently: A ' + JSON.stringify(results[0]) + ' | B ' + JSON.stringify(results[1]),
          ]);
        }
        if (process.env.DIFF_TRACE) console.log(mode, step, label, JSON.stringify(results[0]));
        if (process.env.DIFF_TRACE && String(results[0]).startsWith('threw'))
          await both(s => s[tabName].screenshot({ path: join(tmpdir(), 'fv-diff-threw-' + step + s.label + '.png') }));
        if (args && args.sid && args.aid) {
          recent.unshift({ kind: chosen.kind, sid: args.sid, aid: args.aid, did: results[0], crit: args.crit });
          recent.length = Math.min(recent.length, 24);
        }
        const ta = Date.now();
        await both(s => advance(s));
        if (process.env.DIFF_TRACE)
          console.log(
            '  advance ' +
              (Date.now() - ta) +
              ' ms, tabs ' +
              tabsOf(sides[0]).length +
              ' ' +
              tabsOf(sides[0])
                .map(p => p.url())
                .join(' '),
          );
        // The last offline step: back online, and the outbox drains with the
        // clock moved past every backoff.
        if (offline && !inBlock(blocks.offline, off + 1)) {
          await setOffline(false);
          await both(async s => {
            await Promise.all(tabsOf(s).map(p => p.evaluate(() => window.v2Queue && window.v2Queue.flush())));
            await advance(s, DRAIN_CHUNKS);
          });
          label += ', then back online';
        }
      };
      await withLimit(doStep(), STEP_LIMIT_MS, 'Step ' + step + ' (' + label + ')');
      if (process.env.DIFF_TRACE) console.log('  ' + (Date.now() - t0) + ' ms');
      const screensNow = opts.screensEvery > 0 && (step % opts.screensEvery === 0 || step === opts.steps);
      await compareNow(step, label, screensNow);
      if (step % 25 === 0 && step < opts.steps)
        console.log(mode + ': step ' + step + ' of ' + opts.steps + ', 0 differences so far');
    }
    sameGiven();
    // Requests to any other server than the build's own, over the whole
    // mode. A moment first, for the last of them to be heard of.
    await new Promise(r => setTimeout(r, 300));
    const [xa, xb] = sides.map(s => [...new Set(s.external)].sort());
    counts.external = xa.length;
    if (JSON.stringify(xa) !== JSON.stringify(xb)) {
      throw new Difference(opts.steps, 'the whole run', [
        'requests to other servers: A ' + JSON.stringify(xa) + ' | B ' + JSON.stringify(xb),
      ]);
    }
    return { counts, ledgers: sides.map(s => ({ ...s.ledger })) };
  } finally {
    await Promise.all(sides.map(s => s.context.close().catch(() => {})));
  }
}

/* The phone's Grade tab. */
function phonePick(kind, rng, view) {
  const pieces = view.assessments.filter(a => !a.rubricId && a.scoreMode !== 'points' && a.scoreMode !== 'complete');
  const a = rng.pick(pieces);
  const s = rng.pick(view.students);
  if (kind === 'phoneUndo') return {};
  return a && s ? { sid: s.id, aid: a.id, level: rng.pick([1, 2, 3, 4]), mod: rng.pick([0, 0, 1, -1]) } : {};
}

async function phoneRun(page, kind, args) {
  return page.evaluate(
    ({ kind, args }) => {
      // teacher-mobile/tab-grade.js setScore and undoLastScore, through the
      // phone's own Grader actions, with the phone's undo list kept here.
      const cid = getActiveCourse();
      window.__diffPhoneUndo = window.__diffPhoneUndo || [];
      if (kind === 'phoneUndo') {
        const entry = window.__diffPhoneUndo.pop();
        if (!entry) return 'nothing to undo';
        const allScores = getScores(entry.cid);
        const before = structuredClone(allScores);
        const kept = (allScores[entry.sid] || []).filter(s => !(s.assessmentId === entry.aid && s.tagId === entry.tid));
        entry.prev.forEach(p => kept.push(p));
        allScores[entry.sid] = kept;
        Grader.undoOnPhone(entry.cid, entry.sid, entry.aid, before, allScores);
        return 'undone';
      }
      if (!args.sid) return 'nothing to grade';
      const a = getAssessments(cid).find(x => x.id === args.aid);
      const tid = a ? scoreTagIds(a, cid)[0] : null;
      if (!tid) return 'no key';
      const prev = (getScores(cid)[args.sid] || []).filter(s => s.assessmentId === args.aid && s.tagId === tid);
      window.__diffPhoneUndo.push({ cid, sid: args.sid, aid: args.aid, tid, prev: JSON.parse(JSON.stringify(prev)) });
      const existing = prev[prev.length - 1];
      const level = existing && existing.score === args.level ? 0 : args.level;
      Grader.setLevelOnPhone(cid, args.sid, args.aid, tid, level);
      if (level && args.mod) Grader.setPlusMinusOnPhone(cid, args.sid, args.aid, tid, level, args.mod, '');
      return 'ok';
    },
    { kind, args },
  );
}

function byName(counted) {
  return Object.entries(counted)
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .map(([k, n]) => k + ' ' + n)
    .join(', ');
}

function summaryLine(mode, counts) {
  const kinds = Object.entries(counts.actions)
    .sort((x, y) => (x[0] < y[0] ? -1 : 1))
    .map(([k, n]) => k + ' ' + n)
    .join(', ');
  return (
    mode +
    ': ' +
    counts.steps +
    ' steps; actions: ' +
    kinds +
    '; keys compared ' +
    counts.keys +
    ', IndexedDB records compared ' +
    counts.records +
    ', calls compared ' +
    counts.calls +
    ', screens compared ' +
    counts.screens +
    ', other servers asked ' +
    counts.external +
    '; 0 differences'
  );
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message + '\n' + USAGE);
    return 2;
  }
  if (opts.help || !opts.a || !opts.b) {
    console.log(USAGE);
    return opts.help ? 0 : 2;
  }
  const modes = opts.mode === 'both' ? ['signed-in', 'demo'] : [opts.mode];
  const servers = [];
  let browser = null;
  const started = Date.now();
  /* A server this run started has stopped, and the run did not stop it:
     something outside did. The run ends at once, saying so; going on would
     only report the pages that could no longer load. */
  const serverStopped = info => {
    console.error(
      'The run could not be done: the server it started for build ' +
        info.label +
        ' (process ' +
        info.pid +
        ') stopped ' +
        (info.signal ? 'on ' + info.signal : 'with code ' + info.code) +
        ' while the run was going. The run did not stop it, so something outside the run did. ' +
        'Neither build is at fault: run it again.',
    );
    process.exit(2);
  };
  try {
    const a = await serve(opts.a, 'A', serverStopped);
    servers.push(a);
    const b = await serve(opts.b, 'B', serverStopped);
    servers.push(b);
    browser = await chromium.launch();
    const flags = (opts.offline ? ' --offline' : '') + (opts.twoTabs ? ' --two-tabs' : '');
    // The writer ledger over the whole run, one per side.
    const whole = [{}, {}];
    for (const mode of modes) {
      const t0 = Date.now();
      try {
        const { counts, ledgers } = await runMode(browser, { a: a.url, b: b.url }, mode, opts);
        if (counts.calls) console.log(mode + ': calls compared, by name: ' + byName(counts.callNames));
        for (const line of ledgerLines(mode, ledgers)) console.log(line);
        ledgers.forEach((l, i) => {
          for (const [n, c] of Object.entries(l)) whole[i][n] = (whole[i][n] || 0) + c;
        });
        console.log(
          summaryLine(mode, counts) +
            (opts.quiet ? '' : ' (seed ' + opts.seed + flags + ', ' + Math.round((Date.now() - t0) / 1000) + ' s)'),
        );
      } catch (e) {
        if (e instanceof StepTimeout) {
          console.log(mode + ': STOPPED (seed ' + opts.seed + flags + '): ' + e.message);
          return 2;
        }
        if (!(e instanceof Difference)) throw e;
        console.log(mode + ': DIFFERENCE at step ' + e.step + ' (seed ' + opts.seed + flags + ')');
        console.log('action: ' + e.action);
        for (const line of e.lines.slice(0, 60)) console.log('  ' + line);
        if (e.lines.length > 60) console.log('  … and ' + (e.lines.length - 60) + ' more lines');
        return 1;
      }
    }
    if (!opts.quiet) console.log('Total ' + Math.round((Date.now() - started) / 1000) + ' s');
    if (opts.mustReach) {
      const missed = unreached(opts.mustReach, whole);
      if (missed.length) {
        console.log(
          'NOT REACHED: --must-reach names writers this run did not call on both sides: ' +
            missed.join(', ') +
            '. The run does not guard them: a longer run, another seed, or reading and a test.',
        );
        return 3;
      }
      console.log('Every --must-reach writer was called on both sides: ' + opts.mustReach.join(', '));
    }
    return 0;
  } catch (e) {
    console.error('The run could not be done: ' + (e && e.stack ? e.stack : e));
    return 2;
  } finally {
    if (browser) await browser.close().catch(() => {});
    for (const s of servers) await s.stop().catch(() => {});
  }
}

process.exitCode = await main();
