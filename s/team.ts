// @ts-check
/* team.js — Work Together on the student's page (docs/plans/audio-submissions-plan.md, slice G2; artboards 69,
   59, 60, 70). Behind the build flag workTogether: with it off every hook here answers empty and nothing a
   student sees changes.

   Send Your Work asks blockHtml (s/send.js) for the Work Together block. A press opens the `team` screen: the
   group's code and people (59), Join Group (60), Waiting for Your Teacher's OK (70), or the line that
   the teacher said no. The data is TeamData (s/team-data.js); the words and rows are TeamModel, the HTML is
   TeamView. While a group's screen is open it asks TeamData.get every few seconds and draws only what changed;
   it stops when the screen closes. No class list is ever shown: only the people who joined with the code.

   Demo Mode: #demo-card-team, -team-started, -team-waiting, -team-ok, -team-refused and -team-closed open the
   sample class with Send Work on and TeamData.demo(preset) (app.js asks demoHash). */
/** The Work Together screen open on the page (`S.team`). */
interface TeamScreen {
  aid: string;
  view: string;
  st: TeamState | null;
  code: string;
  msg: string;
  parts: number;
  busy: boolean;
}

(function () {
  'use strict';

  const SP = window.StudentPage;
  if (!SP || !SP.addScreens) return;
  const W = window;
  const POLL_MS = 3000;
  let S = null as (AssignmentsUiState & { team?: TeamScreen | null }) | null; // the page's state (s/student.js)
  let known: Record<string, TeamState> = {}; // what TeamData last said, by piece
  let notes: Record<string, string> = {}; // a refusal to show under the block, by piece
  let asked: Record<string, boolean> = {};
  let timer = 0;

  /**
   * whileCurrent drops a reply for a page that moved on, and never hears a rejection: this hands both to the two functions.
   **/
  function whenCurrent<T>(p: Promise<T>, good: (v: T) => void, bad: (e: unknown) => void) {
    const settled = p.then(
      function (v: T) {
        return { v: v };
      },
      function (e: unknown) {
        return { e: e, failed: true };
      },
    );
    SP.whileCurrent(settled).then(function (r: { v?: T; e?: unknown; failed?: boolean }) {
      return r.failed ? bad(r.e) : good(r.v as T);
    });
  }

  function on() {
    return !!(W.BuildFlags && W.BuildFlags.on('workTogether') && W.TeamData && W.TeamModel && W.TeamView);
  }

  function paint(sel?: string) {
    SP.paint(sel || '');
  }

  function titleOf(aid: string) {
    const v = S && SP.viewOf ? SP.viewOf(S) : null;
    const p = v && v.work.filter(x => x.id === aid)[0];
    return (p && p.title) || '';
  }

  /** Does this piece take a recording (s/rec.js)? Then the group's big button starts one.*/
  function takesRecording(aid: string) {
    const R = W.RecStudent;
    return !!(R && R.on && R.on() && R.takes && R.takes(aid));
  }

  /* ── Send Your Work's block ──────────────────────────────────── */

  /** Asks what the student's group is on a piece, once, and draws the Send screen again when it is known.*/
  function ask(aid: string) {
    if (asked[aid]) return;
    asked[aid] = true;
    whenCurrent(
      W.TeamData.get(aid),
      function (st: TeamState) {
        known[aid] = st;
        if (S && S.screen === 'send' && S.send && S.send.id === aid) SP.whenFree(SP.paintKeepingCaret);
      },
      function () {
        asked[aid] = false;
      },
    );
  }

  /**
   * The Work Together block for the piece on Send Your Work, or ''.
   **/
  function blockHtml(send: StudentSendJob, p: SvPiece) {
    if (!on() || !send || !p || send.revision || send.replace) return '';
    const st = known[p.id];
    if (!st) {
      ask(p.id);
      return '';
    }
    return W.TeamModel.offered(st) ? W.TeamView.blockHtml(st, p.id, notes[p.id] || '') : '';
  }

  /* ── The team screen ─────────────────────────────────────────── */

  function enter(aid: string, view: string, st: TeamState | null) {
    stopPoll();
    S!.team = { aid: aid, view: view, st: st, code: '', msg: '', parts: 0, busy: false };
    S!.screen = 'team';
    notes[aid] = '';
    paint(view === 'join' ? '#sp-tm-code' : '#sp-tm-title');
    if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
    if (view === 'group') startPoll();
    else countParts(aid);
  }

  /** The send screen again, as the student left it. */
  function leaveScreen() {
    stopPoll();
    S!.team = null;
    S!.screen = S!.send ? 'send' : 'assignments';
    paint('#sp-send-title');
  }

  function render(state: NonNullable<typeof S>) {
    const T = state.team;
    const title = T ? titleOf(T.aid) : '';
    const body = !T
      ? ''
      : T.view === 'join'
        ? W.TeamView.joinHtml({ title: title, code: T.code, msg: T.msg, parts: T.parts, busy: T.busy })
        : W.TeamView.groupHtml({ aid: T.aid, title: title, st: T.st!, msg: T.msg, rec: takesRecording(T.aid) });
    const demo = state.demo ? '<p class="sp-fine">This is Demo Mode. Nothing is sent anywhere.</p>' : '';
    return '<main class="sp-main sp-send sp-tm">' + body + demo + '</main>';
  }

  /** A change that worked: remember it and show the group (or the Send screen, when the student left it).*/
  function took(aid: string) {
    return function (st: TeamState) {
      known[aid] = st;
      const here = S && (S.screen === 'send' || (S.screen === 'team' && S.team && S.team.aid === aid));
      if (!here) return;
      if (st.state === 'none') return S!.screen === 'team' ? leaveScreen() : paint('');
      enter(aid, 'group', st);
    };
  }

  /** A refusal: said in plain words where the student pressed.*/
  function refused(aid: string) {
    return function (err: unknown) {
      const text = W.TeamModel.message(err as Error);
      if (S && S.team && S.team.aid === aid) {
        S.team.msg = text;
        S.team.busy = false;
        return paint(S.team.view === 'join' ? '#sp-tm-code' : '');
      }
      notes[aid] = text;
      if (S && S.screen === 'send') paint('');
    };
  }

  function run(aid: string, p: Promise<TeamState>) {
    notes[aid] = '';
    whenCurrent(p, took(aid), refused(aid));
  }

  /** Reads how many parts the student has already recorded, for Join Group (60).*/
  function countParts(aid: string) {
    const R = W.RecData;
    if (!R || !W.BuildFlags.on('recordings')) return;
    whenCurrent(
      R.load(aid),
      function (rec: Recording) {
        const mine = (rec.parts || []).filter(x => x.by === rec.me).length;
        if (S && S.team && S.team.aid === aid && S.team.parts !== mine) {
          S.team.parts = mine;
          if (S.screen === 'team' && S.team.view === 'join') SP.whenFree(() => paint(''));
        }
      },
      function () {},
    );
  }

  /* ── Keeping the group's screen up to date ───────────────────── */

  function stopPoll() {
    if (timer) clearInterval(timer);
    timer = 0;
  }

  function startPoll() {
    stopPoll();
    timer = setInterval(function () {
      const T = S && S.screen === 'team' ? S.team : null;
      if (!T || T.view !== 'group') return stopPoll();
      const aid = T.aid;
      whenCurrent(
        W.TeamData.get(aid),
        function (st: TeamState) {
          if (!S || S.screen !== 'team' || !S.team || S.team.aid !== aid) return;
          known[aid] = st;
          if (JSON.stringify(st) === JSON.stringify(S.team.st)) return;
          S.team.st = st;
          if (st.state === 'none') return leaveScreen();
          SP.whenFree(() => S && S.screen === 'team' && paint(''));
        },
        function () {},
      );
    }, POLL_MS);
  }

  /* ── Presses ─────────────────────────────────────────────────── */

  function onClick(act: string, el: HTMLElement) {
    if (!S || act.indexOf('team-') !== 0 || !on()) return;
    const aid = el.getAttribute('data-piece') || (S.team && S.team.aid) || (S.send && S.send.id) || '';
    if (act === 'team-start') return run(aid, W.TeamData.start(aid));
    if (act === 'team-join-open') return enter(aid, 'join', known[aid] || null);
    if (act === 'team-open' && known[aid]) return enter(aid, 'group', known[aid]);
    if (act === 'team-back' || act === 'team-add') return leaveScreen();
    if (act === 'team-join') return joinNow();
    if (!S.team) return;
    if (act === 'team-leave') return run(aid, W.TeamData.leave(aid));
    if (act === 'team-remove') return run(aid, W.TeamData.remove(aid, el.getAttribute('data-member') || ''));
  }

  function joinNow() {
    const T = S!.team;
    if (!T || T.busy || !W.TeamModel.complete(T.code)) return;
    T.busy = true;
    T.msg = '';
    run(T.aid, W.TeamData.join(T.aid, T.code));
    paint('');
  }

  /** The code box: letters only, capitals, four at most; the four boxes follow without drawing the screen again. */
  function onInput(el: HTMLInputElement) {
    if (!el || el.id !== 'sp-tm-code' || !S || !S.team) return;
    const code = W.TeamModel.clean(el.value);
    if (el.value !== code) el.value = code;
    S.team.code = code;
    S.team.msg = '';
    const boxes = el.parentNode ? el.parentNode.querySelectorAll('.sp-tm-box') : [];
    const model = W.TeamModel.boxes(code);
    Array.prototype.forEach.call(boxes, function (b: HTMLElement, i: number) {
      b.textContent = model[i].ch;
      b.classList.toggle('sp-tm-box-on', model[i].active);
      if (model[i].active) b.insertAdjacentHTML('beforeend', '<span class="sp-tm-caret"></span>');
    });
    const go = document.getElementById('sp-tm-join');
    if (go) (go as HTMLButtonElement).disabled = !W.TeamModel.complete(code);
    const msg = document.querySelector('.sp-tm .sp-tm-msg');
    if (msg) msg.remove();
  }

  /** #demo-card-team[-preset] is the sample class with Send Work on and the preset's world: answers the address Send Work already knows.*/
  function demoHash(hash: string) {
    const m = /^demo-card-team(?:-(started|waiting|ok|refused|closed))?$/i.exec(hash || '');
    if (!m || !W.TeamData) return hash;
    W.TeamData.demo((m[1] || 'none').toLowerCase() as Parameters<Window['TeamData']['demo']>[0]);
    return 'demo-card-send';
  }

  SP.addScreens({
    file: 'team',
    render: { team: render },
    click: onClick,
    input: onInput,
    submit: function (name: string) {
      if (name === 'team-join') joinNow();
    },
    share: function (state: StudentPageState) {
      // A new state is a sign-out (Log Out, another tab, another card): the last student's groups are nobody's now.
      if (state !== S) {
        stopPoll();
        known = {};
        notes = {};
        asked = {};
      }
      S = state;
    },
    test: { teamKnown: () => known },
  });

  W.TeamSend = { blockHtml: blockHtml, demoHash: demoHash };
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
