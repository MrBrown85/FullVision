// @ts-check
/* The student phone page (docs/STUDENT-VOICE-PLAN.md, PR 7; canvas screens
   1–5). A student scans their slip (fullvision.ca/s/#K7M-4QX) or types the
   code, checks it's them, answers one page per part (the questionnaire,
   then its Goal Check-In), and sends. A student card's code is eight
   characters (K7M4-QX2P); a slip's is six.

   It talks only to the student-submit edge function, pinned to
   ca-central-1, with no key: the slip's code is the credential. The code
   sits after # so it never reaches a server log. Answers in progress stay
   in this tab's sessionStorage and are cleared once sent.

   A code is a slip's or a student card's, and the two look alike, so the
   server tells: the code is put to the function's `card` route first
   (app.js) and, when that says it is no card, to `open` as a slip. The
   card route does not count a slip's code as a guess; asking `open` first
   would count every card scan against the slips' limits.

   Demo Mode (#demo for the November Reflection, #demo-about for About Me)
   builds the same screens from shared/questionnaire-templates.js and never
   calls the function.

   This file is the shell: the code box, the identity check, the edge
   function, drafts, Demo Mode, and which screen shows. The questionnaire's
   screens are in questionnaire.js; a
   student card's are in app.js (the card, Is This You?) and assignments.js
   (the Assignments list). They load after this file and hand their screens
   to StudentPage.addScreens.

   The render functions are pure (state in, HTML out) and exposed as
   StudentPage._test for tests. */
import { StudentGrowBox } from './grow-box.ts';
import type { StudentDataPage } from './student-data.ts';

/** What a code opens, as the page holds it in `S.data`: a slip's or card's check, then its parts (Demo Mode's and a card's questionnaire too). */
export interface StudentSlip extends SqData {
  kind?: string;
  also_password?: boolean;
  /** The parts' titles and counts, kept for the check before the parts are shown. */
  preview?: import('../types/strict/L1-09').SlipPart[];
}

/** What matched on a slip or card: the birthday, student number or password typed. */
export type StudentIdent = {
  birthday: string | null;
  student_number: string | null;
  password: string | null;
};

/** The writing editor open on the page (s/writing.ts). */
export interface StudentWriting {
  id: string;
  student: string;
  title: string;
  real: boolean;
  revision: boolean;
  doc: import('../types/strict/L0-04').WritingDoc;
  rev: number;
  savedText: string;
  /** opening | saved | saving | unsaved */
  status: string;
  dirty: boolean;
  saving: boolean;
  /** A newer draft from another device, while the question is up. */
  other: { doc: import('../types/strict/L0-04').WritingDoc; rev: number } | null;
  message: string;
  comments?: import('./writing-drafts.ts').DraftQuote[];
}

/** The writing View Work shows for a returned piece (s/writing-returned.ts). */
export interface StudentWorkWriting {
  id: string;
  state: string;
  body?: import('../types/strict/L0-04').WritingDoc;
  comments?: Array<{ id: string; start: number; end: number; text: string }>;
}

export interface StudentPageState {
  screen: string;
  code: string;
  typed: string;
  data: StudentSlip | null;
  part: number;
  answers: Record<string, SqAnswer>;
  message: string;
  sending: boolean;
  demo: boolean;
  demoSend: boolean;
  send: StudentSendJob | null;
  demoSent: Record<string, StudentDemoSent>;
  realWork: { student: string; reply: StudentRouteReply } | null;
  demoReflect: boolean;
  demoGroup: boolean;
  demoReflections: Record<string, FbReflection> | null;
  demoRevise: boolean;
  demoFix?: boolean;
  demoRevisions: Record<string, FbDemoRevision> | null;
  compare: boolean;
  reflect: RflState | null;
  sendAsk: StudentSendAsk | null;
  ident: StudentIdent | null;
  number: string;
  bday: { m: string; d: string; y: string };
  page: StudentDataPage | null;
  heading: string;
  again: boolean;
  from: string;
  settings: boolean;
  textSize: string;
  reply: SvReplyPage | null;
  tab: string;
  segment: string;
  pick: string;
  card: string;
  logout: boolean;
  feedback: string;
  whole: boolean;
  work: string;
  workPage: number;
  marksOff: boolean;
  workPages: SvUi['workPages'];
  handout: string;
  handoutPiece: string;
  handoutPage: number;
  handoutMenu: boolean;
  handoutPages: SvUi['handoutPages'];
  form: string;
  back: string;
  realForms: { student: string; questionnaires: StudentFormRow[] } | null;
  cardForm: { student: string; id: string } | null;
  calm?: boolean;
  demoRec?: boolean;
  demoFail?: ((page: number, send: StudentSendJob) => boolean) | null;
  reflectOn?: string | null;
  realFeedback?: FbHeld | null;
  realGroups?: { student: string; reply: FbGroups } | null;
  realRevisionPages?: FbPagesHeld | null;
  preview?: boolean;
  otherOn?: Record<string, boolean>;
  demoParts?: SqPart[];
  writing?: StudentWriting | null;
  /** Demo Mode's drafts of Write Your Work, by 'student:piece' (s/writing-drafts.ts). */
  demoWriting?: Record<string, { doc: import('../types/strict/L0-04').WritingDoc; rev: number; at?: string }>;
  workWriting?: StudentWorkWriting | null;
  demoContext?: SqData['context'];
  /** Check and Send's draft and where the student was, while a handout opened from it is open (s/send-note.ts). */
  handoutFrom?: { send: StudentSendJob; resource: string; y: number } | null;
  /** The recording screens' state (s/rec.ts), Listen to Recording (s/rec-feedback-play.ts) and Fix and Send Again (s/rec-revise.ts). */
  rec?: import('./rec.ts').RecScreen | null;
  rch?: import('./rec-feedback-play.ts').RecHearState | null;
  rcr?: import('./rec-revise.ts').RecReviseState | null;
}
export let StudentPage = (function () {
  'use strict';

  // A slip's code is six characters, a card's eight (Colin, Nov 10), from
  // the same alphabet. Only the server says which a code is.
  const CODE_RE = /^[ABCDEFGHJKMNPQRTUVWXYZ2346789]{6}(?:[ABCDEFGHJKMNPQRTUVWXYZ2346789]{2})?$/;

  const MESSAGES: Record<string, string> = {
    not_found:
      'This code was not recognized. Check the letters and numbers on your card. If you have a newer card, use that one. If not, ask your teacher for a new card.',
    used: 'This slip is already used. Ask your teacher for a new slip if you need to change something.',
    closed: 'These questions are closed now. Ask your teacher if you still need to answer.',
    not_open_yet: 'These questions are not open yet.',
    locked: 'Too many attempts. Wait 15 minutes and try again.',
    busy: 'FullVision is busy. Wait one minute and try again.',
    invalid: 'Part of your answer could not be saved. Check your answers and try again.',
    empty: 'Answer at least one question before you submit.',
    network: 'FullVision could not be reached. Check the internet connection and try again. Your answers are kept.',
    wrong_birthday: 'This birthday does not match. Check the month, day and year.',
    wrong_identity: 'The information does not match. Check your birthday or student number.',
    wrong_password: 'This password does not match. Check the password on your slip.',
    slip_locked: 'This slip is locked after too many incorrect attempts. Ask your teacher for a new slip.',
    reprint: 'This slip needs to be printed again. Ask your teacher for a new slip.',
    // A student card (app.js). A teacher unlocks a card; a slip is replaced.
    card_not_found: 'This code was not recognized. Check the letters and numbers on your card.',
    wrong_card_password: 'This password does not match. Check the password on your card.',
    card_locked: 'This card is locked after too many incorrect attempts. Ask your teacher to unlock it.',
    // A card that won't open says why (Colin, Nov 9).
    card_closed: 'The student page is turned off for this class. Ask your teacher.',
    card_expired: 'This card has expired. Ask your teacher for a new card.',
    card_reprint: 'This card needs to be printed again. Ask your teacher for a new card.',
    card_stopped: 'This card has been replaced. Ask your teacher for your new card.',
    card_gone: 'Your page for this class is no longer available. Ask your teacher.',
    card_network: 'FullVision could not be reached. Check the internet connection and try again.',
    signed_out: 'You are signed out. Scan or type your card to open your page again.',
  };
  const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  // Set by start() (freshState, then share()) before any use.
  let S = null as unknown as StudentPageState;

  function freshState() {
    return {
      screen: 'start', // start | loading | confirm | notme | part | sent
      code: '',
      typed: '',
      data: null, // {token, student, course, parts, context}
      part: 0,
      answers: {},
      message: '',
      sending: false,
      demo: false,
      // Sending work (s/send.js): Demo Mode's Send Work switch, the send under way, what the sample has
      // in (by piece), and the question over a card (Withdraw Work?, Replace Photos?).
      demoSend: false,
      send: null,
      demoSent: {},
      realWork: null, // a real card: { student, reply }, the `work` reply for a class with Send Work on, or with pages in (View Work)
      // Reflect on Feedback (s/reflect.js, S10): Demo Mode's switch, what the sample has sent (s/feedback.js), the screen.
      demoReflect: false,
      demoGroup: false, // #demo-card-group: a piece sent as One per Group (s/feedback.js, S12-F1)
      demoReflections: null,
      demoRevise: false, // Revisions (S11-F2): #demo-card-revise, and what it has asked and been sent (s/feedback.js)
      demoRevisions: null,
      compare: false, // Compare Versions is open on the piece Your Feedback names
      reflect: null,
      sendAsk: null,
      ident: null, // what matched on a questionnaire slip, kept to open again if the session runs out
      number: '', // the student number or slip password as typed
      bday: { m: '', d: '', y: '' }, // the pickers as chosen
      page: null, // a card's page for one class, as student-data.js reads it
      heading: '', // the loading screen's title when it is not a slip's: a card's page, or a code not yet known
      again: false, // a card's page couldn't be reached: offer Try Again
      from: '', // 'card' when the code was typed on one of the card's screens
      settings: false, // a card's page: Settings (the gear) is open over it (page-view.js)
      textSize: '', // a card's page: the Text Size chosen in Settings, 'large' or 'larger' ('' is Normal)
      reply: null, // a card's page: the server's `page` reply, which student-view.js draws from
      tab: 'assignments', // a card's page: assignments | learning | questionnaires (Reflections)
      segment: 'outstanding', // the Assignments tab: outstanding | upcoming
      pick: '', // the Assignments tab: the card picked
      card: '', // My Learning: the card of a piece sent, open
      logout: false, // Sign Out? is asking
      feedback: '', // the piece Your Feedback is open on
      whole: false, // Rubric is showing for that piece
      work: '', // Your Feedback: View Work is open on this piece (s/feedback.js, S9-F3)
      workPage: 0, // View Work: the page showing, from 0
      marksOff: false, // View Work: Show Marks is off
      workPages: null, // View Work: the pages fetched, { id, state, pages } (s/feedback.js)
      handout: '', // the Assignments tab: the handout open in the page (Handouts and Links)
      handoutPiece: '', // the piece that handout is on
      handoutPage: 0, // the handout: the page showing, from 0
      handoutMenu: false, // the handout: Save or Print, the sheet, is open (s/handouts.js)
      handoutPages: null, // the handout: the pages fetched, { id, state, pages, asked } (s/handouts.js)
      form: '', // Reflections: the one picked on a Chromebook
      back: '', // a questionnaire opened from a card's page: the tab to go back to
      realForms: null, // a real card: { student, questionnaires }, the `forms` reply (app.js)
      cardForm: null, // a questionnaire opened from a real card's page: { student, id } (app.js)
    };
  }

  /* ── Small helpers ─────────────────────────────────────────── */

  function cleanCode(s: unknown) {
    return String(s || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  /* "Science 8 · Block B", as the class list shows it. */
  function className(course: { name?: string; block?: unknown } | null | undefined) {
    const name = (course && course.name) || '';
    const b = String((course && course.block) || '').trim();
    if (!b) return name;
    const label = /^[A-Za-z0-9]{1,2}$/.test(b) ? 'Block ' + b.toUpperCase() : b;
    return name.toLowerCase().indexOf(label.toLowerCase()) >= 0 ? name : name + ' \u00b7 ' + label;
  }

  /* As it is printed: a slip's K7M-4QX, a card's K7M4-QX2P. Anything
     else is shown as typed. */
  function prettyCode(c: string) {
    const half = c.length === 6 || c.length === 8 ? c.length / 2 : 0;
    return half ? c.slice(0, half) + '-' + c.slice(half) : c;
  }

  function fmtDate(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) {
    if (!iso) return '';
    const t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
    return isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-CA', opts || { month: 'long', day: 'numeric' });
  }

  /* ── Rendering ─────────────────────────────────────────────── */

  function header(title: string, sub: string, progress?: string) {
    return (
      '<header class="sp-head"><div class="sp-head-row"><div class="sp-head-title">' +
      esc(title) +
      '</div>' +
      (progress ? '<div class="sp-head-sub">' + esc(sub) + '</div>' : '') +
      '</div>' +
      (progress ? progress : '<div class="sp-head-sub">' + esc(sub) + '</div>') +
      '</header>'
    );
  }

  /* `form` names the form for a screen file that opens the code itself
     (addScreens' submit); without it the shell opens the code as a slip. */
  function codeBox(state: StudentPageState, label: string, top?: boolean, form?: string) {
    return (
      '<form class="sp-code-box' +
      (top ? ' sp-code-box-top' : '') +
      '" data-form="' +
      (form || 'code') +
      '" novalidate>' +
      '<label for="sp-code">' +
      esc(label) +
      '</label><div class="sp-code-row">' +
      '<input id="sp-code" class="sp-input" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" value="' +
      esc(state.typed) +
      '"><button type="submit" class="sp-btn sp-btn-quiet sp-btn-small">Open</button></div>' +
      (state.message && (state.screen === 'start' || (state.screen === 'confirm' && !(state.data && state.data.check)))
        ? '<p class="sp-msg" role="alert">' + esc(state.message) + '</p>'
        : '') +
      '</form>'
    );
  }

  function renderStart(state: StudentPageState) {
    return (
      header('Student Questions', 'FullVision') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello"><h1 class="sp-big">Answer Your Teacher\u2019s Questions</h1>' +
      '<p class="sp-lead">Scan the QR code on your card with your phone camera, or type the code below.</p></section>' +
      codeBox(state, 'Type the code on your card', true) +
      '</main>'
    );
  }

  // The desktop's loading screen with lines for students
  // (shared/loading-screen.js); paint() starts the lines turning.
  // The page's name while it does not know whose page it is opening.
  const NEITHER = 'FullVision';

  function renderLoading(state: StudentPageState | null | undefined) {
    const heading = (state && state.heading) || '';
    const body = window.FVLoading
      ? window.FVLoading.html('student', 'Opening your page', true)
      : '<p class="sp-lead sp-msg-calm" role="status">Loading Page…</p>';
    return (
      header(heading || 'Student Questions', heading === NEITHER ? '' : 'FullVision') +
      '<main class="sp-main sp-main-center sp-main-middle">' +
      body +
      '</main>'
    );
  }

  /* A scanned or typed code could not be looked up, so the page does not
     know yet whether it is a card's or a slip's, and speaks as neither: no
     "slip", no "card", no code box that names one. */
  function renderUnreached(state: StudentPageState) {
    return (
      header(NEITHER, '') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello"><p class="sp-lead" role="alert">' +
      esc(state.message || MESSAGES.card_network) +
      '</p></section>' +
      '<button type="button" class="sp-btn sp-btn-primary" data-act="code-retry"' +
      (state.sending ? ' disabled' : '') +
      '>' +
      (state.sending ? 'Loading\u2026' : 'Try Again') +
      '</button>' +
      '</main>'
    );
  }

  function partCount(p: { questions?: Array<{ teacher_only?: boolean }> }) {
    return (p.questions || []).filter(function (q) {
      return !q.teacher_only;
    }).length;
  }

  /* Before the check the slip shows only what the questions are called and
     how many there are (open's preview); after it, the questions. */
  function slipParts(d: import('../types/strict/L1-09').SlipData): import('../types/strict/L1-09').SlipPart[] {
    if (d.parts) {
      return d.parts.map(function (p) {
        return { title: p.title, count: partCount(p) };
      });
    }
    return d.preview || [];
  }

  /* What the student is holding: a card (app.js) or a slip. */
  function paperOf(data: { kind?: string } | null | undefined) {
    return data && data.kind === 'card' ? 'card' : 'slip';
  }

  /* Who are you? A birthday or student number, or the slip's or card's
     password. */
  function identityFields(state: StudentPageState) {
    const by = state.data!.check;
    const paper = paperOf(state.data!);
    const msg = state.message ? '<p class="sp-msg" role="alert" id="sp-check-msg">' + esc(state.message) + '</p>' : '';
    // With a message up, each field says it is the one the message is about.
    const told = state.message ? ' aria-describedby="sp-check-msg" aria-invalid="true"' : '';
    if (by === 'password') {
      return (
        '<p class="sp-lead">To confirm your identity, type the password printed on your ' +
        paper +
        '.</p>' +
        '<label class="sp-sub-label" for="sp-ident">Password</label>' +
        '<input id="sp-ident" class="sp-input" inputmode="numeric" autocomplete="off" maxlength="16"' +
        told +
        ' value="' +
        esc(state.number) +
        '">' +
        msg
      );
    }
    // A password printed before the teacher added a birthday or number still
    // works: the same box takes it.
    const pw = !!state.data!.also_password;
    return (
      '<p class="sp-lead">To confirm your identity, enter your birthday or your student number' +
      (pw ? ', or the password on your ' + paper : '') +
      '.</p>' +
      birthdayPickers(state, told) +
      '<div class="sp-or" aria-hidden="true">or</div>' +
      '<label class="sp-sub-label" for="sp-ident">' +
      (pw ? 'Student Number or Password' : 'Student Number') +
      '</label>' +
      '<input id="sp-ident" class="sp-input" inputmode="numeric" autocomplete="off" maxlength="32"' +
      told +
      ' value="' +
      esc(state.number) +
      '">' +
      msg
    );
  }

  // `told` is extra attributes for each picker (identityFields' pointer at its message).
  function birthdayPickers(state: StudentPageState, told: string) {
    const b = state.bday || {};
    const now = new Date().getFullYear();
    const years: number[] = [];
    for (let y = now - 5; y >= now - 25; y--) years.push(y);
    const opt = function (v: string | number, label: string | number, cur: unknown) {
      return '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + label + '</option>';
    };
    const sel = function (id: string, label: string, opts: string) {
      return (
        '<div class="sp-bday-f"><label class="sp-sub-label" for="' +
        id +
        '">' +
        label +
        '</label><select class="sp-input sp-select" id="' +
        id +
        '"' +
        (told || '') +
        '><option value=""></option>' +
        opts +
        '</select></div>'
      );
    };
    let days = '';
    for (let d = 1; d <= 31; d++) days += opt(d, d, b.d);
    return (
      '<div class="sp-bday">' +
      sel(
        'sp-bm',
        'Month',
        MONTHS.map(function (m, i) {
          return opt(i + 1, m, b.m);
        }).join(''),
      ) +
      sel('sp-bd', 'Day', days) +
      sel(
        'sp-by',
        'Year',
        years
          .map(function (y) {
            return opt(y, y, b.y);
          })
          .join(''),
      ) +
      '</div>'
    );
  }

  function renderNotMe(state: StudentPageState) {
    return (
      header('Student Questions', (state.data && state.data.course.name) || 'FullVision') +
      '<main class="sp-main sp-main-center sp-main-middle">' +
      '<section class="sp-card sp-hello"><h1 class="sp-big">Give This Slip Back</h1>' +
      '<p class="sp-lead">This slip is for someone else. Return it to your teacher and ask for your own card.</p></section>' +
      '<button type="button" class="sp-btn sp-btn-line" data-act="restart">Use Different Code</button>' +
      '</main>'
    );
  }

  function renderMessage(state: StudentPageState) {
    return (
      header('Student Questions', 'FullVision') +
      '<main class="sp-main sp-main-center">' +
      '<section class="sp-card sp-hello"><p class="sp-lead" role="alert">' +
      esc(state.message) +
      '</p></section>' +
      codeBox(Object.assign({}, state, { message: '' }), 'Type the code on your card', true) +
      '</main>'
    );
  }

  /* ── The screen files ──────────────────────────────────────── */

  /* questionnaire.js, app.js and assignments.js each hand over
       {file, render: {screen name: Function}, click, input, submit, start,
        share, test}.
     render joins the screens below. click(act, el), input(el) and
     submit(name, form) get what this file's own handlers don't take.
     start(hash) is asked first when the page opens and returns true when
     the address is its own (a demo address). A screen file keeps its own S
     and root, the same objects as the ones here: share(S, root) hands them
     over again each time either is replaced. test adds to
     StudentPage._test. */
  const SCREENS: Record<string, (state: StudentPageState) => string> = {
    loading: renderLoading,
    notme: renderNotMe,
    message: renderMessage,
    unreached: renderUnreached,
  };
  const files: import('../types/strict/L1-09').StudentScreenFile[] = [];

  function addScreens(f: import('../types/strict/L1-09').StudentScreenFile) {
    files.push(f);
    Object.assign(SCREENS, f.render);
    Object.assign(api._test, f.test);
    f.share(S, root);
  }

  function share() {
    files.forEach(function (f) {
      f.share(S, root);
    });
  }

  function render(state: StudentPageState) {
    return (SCREENS[state.screen] || renderStart)(state);
  }

  /* ── The edge function ─────────────────────────────────────── */

  function endpoint() {
    const base = ((window.__ENV && window.__ENV.SUPABASE_URL) || '').replace(/\/$/, '');
    return base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
  }

  /* Replies are applied only for the code or session that asked. The turn
     moves on whenever what the page is opening changes: the page starts
     over (a new address), a new code is typed, the state is reset (Type a
     Different Code, Done, signed out), or a screen file says so. A reply
     that lands after that belongs to something no longer on the page, and
     is dropped: its promise never settles, so nothing that waited on it
     runs. This is the one place that is decided, for a slip, a card and
     Demo Mode alike: `call` goes through it, and so does app.js's `ask`. */
  let turn = 0;
  function newTurn() {
    turn += 1;
  }
  function whileCurrent<T>(promise: T | PromiseLike<T>) {
    const mine = turn;
    return new Promise<T>(function (resolve) {
      Promise.resolve(promise).then(function (value) {
        if (mine === turn) resolve(value);
      });
    });
  }

  function call(body: unknown) {
    return whileCurrent(send(body));
  }

  function send(body: unknown) {
    return fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
      .then(function (res) {
        return res.json().catch(function () {
          return { ok: false, error: 'network' };
        });
      })
      .catch(function () {
        return { ok: false, error: 'network' };
      });
  }

  function messageFor(res: StudentRouteReply) {
    const e = (res && res.error) || 'network';
    if (e === 'not_open_yet' && res.opens_on) return 'These questions open on ' + fmtDate(res.opens_on) + '.';
    return MESSAGES[e] || MESSAGES.network;
  }

  /* ── Drafts (this tab only) ────────────────────────────────── */

  /* A slip's draft is kept under its code. A questionnaire opened from a
     card's page has no code of its own: its draft is kept by the student
     and the questionnaire, all of a card's drafts under one key, and that
     key goes at every sign-out (app.js), as everything else of the
     student's does (ruling 138). */
  const CARD_DRAFTS = 'fv-s-card-drafts';
  function cardDrafts(): Record<string, { answers: StudentPageState['answers']; part: number }> {
    try {
      const all = JSON.parse(sessionStorage.getItem(CARD_DRAFTS) || 'null');
      return all && typeof all === 'object' ? all : {};
    } catch (e) {
      return {};
    }
  }
  const cardDraftId = () => S.cardForm!.student + ':' + S.cardForm!.id;
  const draftKey = () => 'fv-s-draft-' + S.code;
  /* While a student types, the draft is kept once they pause (DRAFT_PAUSE_MS), not on every key:
     each keep turns every answer into text. Any other keep, a clear, and the page being hidden or
     closed keep or drop it at once. */
  const DRAFT_PAUSE_MS = 400;
  let draftLater = null as number | null;
  function saveDraftSoon() {
    const mine = S;
    clearTimeout(draftLater as number);
    draftLater = setTimeout(function () {
      draftLater = null;
      if (S === mine) saveDraft();
    }, DRAFT_PAUSE_MS);
  }
  function draftNow() {
    if (draftLater) saveDraft();
  }
  function saveDraft() {
    clearTimeout(draftLater as number);
    draftLater = null;
    if (!S || S.demo) return;
    try {
      if (S.cardForm) {
        const all = cardDrafts();
        all[cardDraftId()] = { answers: S.answers, part: S.part };
        sessionStorage.setItem(CARD_DRAFTS, JSON.stringify(all));
        return;
      }
      // A card's own code never names a draft.
      if (!S.code || S.back) return;
      sessionStorage.setItem(draftKey(), JSON.stringify({ answers: S.answers, part: S.part }));
    } catch (e) {
      /* private mode: the answers stay on the page */
    }
  }
  function loadDraft() {
    try {
      const d = S.cardForm ? cardDrafts()[cardDraftId()] : JSON.parse(sessionStorage.getItem(draftKey()) || 'null');
      if (d && d.answers && typeof d.answers === 'object') S.answers = d.answers;
    } catch (e) {
      /* nothing saved */
    }
  }
  function clearDraft() {
    clearTimeout(draftLater as number);
    draftLater = null;
    try {
      if (S.cardForm) {
        const all = cardDrafts();
        delete all[cardDraftId()];
        if (Object.keys(all).length) sessionStorage.setItem(CARD_DRAFTS, JSON.stringify(all));
        else sessionStorage.removeItem(CARD_DRAFTS);
        return;
      }
      sessionStorage.removeItem(draftKey());
    } catch (e) {
      /* nothing to clear */
    }
  }
  // Every card's draft in this tab, at sign-out.
  function wipeCardDrafts() {
    clearTimeout(draftLater as number);
    draftLater = null;
    try {
      sessionStorage.removeItem(CARD_DRAFTS);
    } catch (e) {
      /* nothing kept */
    }
  }

  /* ── Demo Mode ─────────────────────────────────────────────── */

  function demoData(which: string) {
    // The teacher-built sample (s/questionnaire.js): no template behind it.
    if (which === 'custom' && (api as typeof api & { demoCustom?: () => unknown }).demoCustom)
      return (api as typeof api & { demoCustom: () => unknown }).demoCustom();
    const tpls = typeof QUESTIONNAIRE_TEMPLATES !== 'undefined' ? QUESTIONNAIRE_TEMPLATES : [];
    function part(id: string, extra?: Record<string, unknown>) {
      const t = tpls.find(function (x) {
        return x.id === id;
      });
      if (!t) return null;
      return Object.assign(
        {
          id: 'demo-' + id,
          kind: t.kind,
          title: t.title,
          theme: t.theme,
          grade: t.grade,
          questions: t.questions.map(function (q, i) {
            return Object.assign({ id: 'demo-' + id + '-' + i, core_ids: [], options: {} }, q);
          }),
        },
        extra || {},
      );
    }
    const parts =
      which === 'about' ? [part('about-me')] : [part('core-8-1'), part('goal-checkin', { title: 'Goal Check-In' })];
    return {
      ok: true,
      token: 'demo',
      student: { first_name: 'Cece' },
      course: { name: 'Science 8', block: 'B' },
      parts: parts.filter(Boolean),
      context:
        which === 'about'
          ? {}
          : {
              course_goal: {
                text: 'Hand in labs on time by finishing my data table in class.',
                at: new Date().getFullYear() + '-09-15T12:00:00Z',
              },
            },
    };
  }

  /* For Demo Mode only, by import() with its literal path (so a build that follows imports finds it). done() runs
     once it is in or has failed, as its tag's onload and onerror did; its bridge sets QUESTIONNAIRE_TEMPLATES. */
  function loadDemoTemplates(done: () => void) {
    if (typeof QUESTIONNAIRE_TEMPLATES !== 'undefined') return done();
    import('../shared/questionnaire-templates.ts').then(done, done);
  }

  /* ── Flow ──────────────────────────────────────────────────── */

  // Set by start() before any use.
  let root = null as unknown as HTMLElement;

  function paint(focusSel?: string | null) {
    if (!root) return;
    const y = StudentGrowBox.at();
    // html-safe: the page's render (the name is shared), over this file's screens and the ones questionnaire.js, app.js and assignments.js add: every screen escapes server and typed text with esc; q.id is a question uuid; a result on the Assignments list is calc.js's text, escaped.
    root.innerHTML = render(S);
    if (S.screen === 'loading' && window.FVLoading) window.FVLoading.start(root, 'student');
    StudentGrowBox.growAll(root.querySelectorAll('textarea.sp-text, textarea.sp-send-note'), y);
    rovingRadios(root);
    // A screen file's own step once its screen is drawn (assignments.js: the cards follow the swipe).
    files.forEach(function (f) {
      if (f.drawn) f.drawn(root, S);
    });
    const f = (focusSel ? root.querySelector(focusSel) : null) as HTMLElement | null;
    if (f && !(f.tagName === 'SELECT' && window.SendWordFrom && window.SendWordFrom.touch())) f.focus(); // a phone's picker opens on focus
  }

  /* A redraw the student did not ask for (an answer from the server, a
     bulletin posted) waits while a finger or the mouse is down. Drawn under
     a press, the button is replaced before the finger lifts and the tap
     does nothing: these redraws come in a burst as the page opens, just
     when a student starts tapping (Nov 25 2026). `run` goes now, or once
     the press is over; a press counts for 700 ms at most, so a lift the
     page never hears of holds nothing back. Each `run` checks for itself
     that its screen is still the one showing. */
  const PRESS_MS = 700;
  let pressAt = 0;
  let pressTimer = 0;
  const waiting: Array<() => void> = [];
  // True while a press is under way: `run` is kept and goes when it ends.
  function later(run: () => void) {
    if (!pressAt || Date.now() - pressAt >= PRESS_MS) return false;
    if (waiting.indexOf(run) === -1) waiting.push(run);
    return true;
  }
  function whenFree(run: () => void) {
    if (!later(run)) run();
  }

  /* Something open over the list, in the list's place: Your Feedback, See
     Your Work, a handout, a sent piece's card, a bulletin's file. Closing
     one used to leave the page at its top, the row it was opened from out
     of sight (Nov 25 2026). s/app.js (showPart) calls before() ahead of a
     press's change and after() once the page is drawn. */
  function overList(u: import('../types/strict/L1-09').ListState) {
    return !!(u.feedback || u.work || u.handout || u.card || u.bulletinFile);
  }
  function pageY() {
    return typeof window !== 'undefined' ? window.scrollY || window.pageYOffset || 0 : 0;
  }
  let listAt = null as { y: number; tab: string; segment: string } | null; // { y, tab, segment }: the list's scroll when something opened over it
  const listScroll = {
    before: function (u: import('../types/strict/L1-09').ListState) {
      return { over: overList(u), y: pageY(), tab: u.tab, segment: u.segment };
    },
    /* `top`: the press is a move that starts at the top (a tab, a segment,
       something opening), unless it is a close. Closed: the list where the
       student left it; where that is not known, where the focus put it,
       with the row in view. */
    after: function (
      was: import('../types/strict/L1-09').ListMark,
      u: import('../types/strict/L1-09').ListState,
      top: boolean,
    ) {
      const same = function (at: { tab: string; segment: string } | null) {
        return !!at && at.tab === u.tab && at.segment === u.segment;
      };
      const isOver = overList(u);
      // Opened over the list it was tapped on: that list's scroll is kept for the way back.
      if (!was.over && isOver) listAt = same(was) ? was : null;
      const back = was.over && !isOver && same(listAt) ? listAt : null;
      if (!isOver) listAt = null;
      if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return;
      if (!back) {
        if (top && !(was.over && !isOver)) window.scrollTo(0, 0);
        return;
      }
      // The list may still be growing (thumbnails): tried again for a few frames while it is too short.
      let tries = 10;
      (function set() {
        window.scrollTo(0, back.y);
        if (Math.abs(pageY() - back.y) > 1 && tries-- > 0 && typeof requestAnimationFrame === 'function')
          requestAnimationFrame(set);
      })();
    },
  };
  function pressEnds(after: number) {
    pressAt = 0;
    if (pressTimer) clearTimeout(pressTimer);
    // After the click the lift brings, which comes a moment later on a phone.
    pressTimer = setTimeout(function () {
      pressTimer = 0;
      if (pressAt) return; // pressed again already: that press's end runs them
      waiting.splice(0).forEach(function (run) {
        run();
      });
    }, after);
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener(
      'pointerdown',
      function () {
        pressAt = Date.now();
        if (pressTimer) clearTimeout(pressTimer);
        pressTimer = setTimeout(function () {
          pressEnds(0);
        }, PRESS_MS);
      },
      { capture: true, passive: true },
    );
    ['pointerup', 'pointercancel'].forEach(function (name) {
      window.addEventListener(
        name,
        function () {
          if (pressAt) pressEnds(60);
        },
        { capture: true, passive: true },
      );
    });
  }

  /* paint(), with the text box being typed in (s/send.js's note) given
     back its focus and caret: a page drawn again under the student's
     typing, as a photo is ready. */
  function paintKeepingCaret() {
    const el = (typeof document !== 'undefined' ? document.activeElement : null) as HTMLTextAreaElement | null;
    const at = (el && el.id && el.tagName === 'TEXTAREA' ? [el.id, el.selectionStart, el.selectionEnd] : null) as
      [string, number, number] | null;
    paint();
    const box = (at && document.getElementById(at[0])) as HTMLTextAreaElement | null;
    if (!box || !root.contains(box)) return;
    box.focus({ preventScroll: true });
    if (box.setSelectionRange)
      box.setSelectionRange((at as [string, number, number])[1], (at as [string, number, number])[2]);
  }

  /* Each set of choices is one Tab stop, as a radio group is: the chosen
     one, or the first; the arrow keys move inside it. */
  function rovingRadios(el: HTMLElement) {
    el.querySelectorAll('[role="radiogroup"]').forEach(function (g) {
      const radios = Array.prototype.slice.call(g.querySelectorAll('[role="radio"]'));
      if (!radios.length) return;
      const on = radios.filter(function (r) {
        return r.getAttribute('aria-checked') === 'true';
      })[0];
      radios.forEach(function (r) {
        r.setAttribute('tabindex', r === (on || radios[0]) ? '0' : '-1');
      });
    });
  }

  /* A slip that locked on this phone stays locked when the page is opened
     again (the server says so only after another try). */
  function lockKey(code: string) {
    return 'fv-s-locked-' + code;
  }
  function markSlipLocked(code: string) {
    try {
      localStorage.setItem(lockKey(code), '1');
    } catch (e) {
      /* private mode: the server still refuses it */
    }
  }

  /* "2 tries left." and, before the last, what happens after it. */
  function triesLeftText(n: number | null | undefined, paper: string) {
    if (n == null) return '';
    if (n === 1 && paper === 'card')
      return ' 1 try left. Another incorrect attempt locks this card, and your teacher must unlock it.';
    if (n === 1)
      return ' 1 try left. Another incorrect attempt locks this slip, and you will need a new one from your teacher.';
    return ' ' + n + ' tries left.';
  }

  /* A typed or scanned code. It is put to the card's screens
     (app.js's `card`, which asks the function's `card` route).
     `card(code)` gives a promise of
       true         a card: its screen is drawn;
       false        not a card: the function said so (or is the one deployed
                    before cards, which does not know the question);
       'locked'     this address has made too many wrong tries on cards;
       'unreached'  no answer the page can use (no internet, a server
                    error, a timeout).
     After false, the code is no card: "This code was not recognized." After the
     other two it is not known what the code is, so the page speaks as
     neither (`unreached`).
     `from` is 'card' when the code was typed on one of the card's screens:
     a code that opens nothing is then answered there (app.js's `refused`). */
  function openCode(code: string, from?: string) {
    const c = cleanCode(code);
    S.typed = prettyCode(c);
    if (!CODE_RE.test(c)) {
      S.message = MESSAGES.not_found;
      S.screen = S.screen === 'confirm' ? 'confirm' : 'start';
      paint('#sp-code');
      return Promise.resolve();
    }
    newTurn();
    S.code = c;
    S.cardForm = null;
    S.from = from || '';
    S.message = '';
    S.sending = false;
    // Not known yet whose page this is: the loading screen says neither.
    if (!S.demo) S.heading = NEITHER;
    S.screen = 'loading';
    paint();
    const cards = files.filter(function (f) {
      return !!f.card;
    })[0] as import('../types/strict/L1-09').CardScreenFile | undefined;
    const onCard = from === 'card' ? cards : null;
    return (cards ? cards.card(c) : Promise.resolve(false)).then(function (said) {
      if (said === true) return undefined;
      return notACard(said, onCard);
    });
  }

  /* Nothing opened, and it is not known whether the code is a card's or a
     slip's. Typed on a card's screen, that screen says so; scanned, or
     typed anywhere else, the neutral screen does, with Try Again. `why` is
     'locked' or 'busy' when the function said so, else the code could not
     be looked up. */
  function unreached(cards: import('../types/strict/L1-09').CardScreenFile | null | undefined, why: string) {
    const e = why === 'locked' || why === 'busy' ? why : 'network';
    if (cards && cards.refused({ ok: false, error: e })) return;
    S.message = e === 'network' ? '' : MESSAGES[e];
    S.screen = 'unreached';
    paint('[data-act="code-retry"]');
  }

  /* A code the card route did not recognise. Slips are gone (migration
     2026112414), so a code that is no card is a code that didn't work.
     `cardSaid` is false, 'locked' or 'unreached' (openCode); after the last
     two it is not known what the code is, so the page speaks as neither. */
  function notACard(
    cardSaid: boolean | string,
    cards: import('../types/strict/L1-09').CardScreenFile | null | undefined,
  ) {
    if (cardSaid !== false) {
      unreached(cards, cardSaid === 'locked' ? 'locked' : 'network');
      return;
    }
    const res = { ok: false, error: 'not_found' };
    // Typed on a card's screen and it opened nothing: that screen answers.
    if (cards && cards.refused(res)) return;
    S.message = messageFor(res);
    S.screen = 'message';
    paint();
  }

  /* The focus has gone back to a box that holds the answer that was wrong.
     Its text is selected, so typing the right one replaces it: typed after
     it, "0123456" on "999" would be a second wrong try, and five lock the
     card. A birthday picker needs nothing: choosing replaces its choice. */
  function selectAnswer(sel: string | null | undefined) {
    const el = (sel && root ? root.querySelector(sel) : null) as HTMLInputElement | null;
    if (el && el.tagName === 'INPUT' && typeof el.select === 'function') el.select();
  }

  /* A questionnaire slip: the birthday, student number or slip password
     hands over the questions. A session that ran out opens again from the
     code, once.

     A student card (app.js) reads the same fields and gets the same
     messages, and does its own asking and its own next step:
       card = { send(ident) → a promise of the reply, ok(reply),
                messageScreen: the screen a refusal shows on,
                message(reply) → the card's words for a refusal,
                stops(reply) → whether that refusal ends the check }. */
  function verifyIdentity(card?: import('../types/strict/L1-09').CardCheck | null) {
    const by = S.data!.check;
    const paper = paperOf(S.data!);
    // Prettier moves this cast to the wrong brackets, so it leaves the line alone.
    // prettier-ignore
    const typed = (((root.querySelector('#sp-ident') || {}) as HTMLInputElement).value || '').trim();
    const m = ((root.querySelector('#sp-bm') || {}) as HTMLInputElement).value || '';
    const dd = ((root.querySelector('#sp-bd') || {}) as HTMLInputElement).value || '';
    const y = ((root.querySelector('#sp-by') || {}) as HTMLInputElement).value || '';
    S.number = typed;
    S.bday = { m: m, d: dd, y: y };
    const ident: StudentIdent = {
      birthday: null,
      student_number: null,
      password: null,
    };
    /* On a card, a message leaves the focus on the field it is about: the
       one typed in, or the first. The screen was drawn again, so without
       this the focus is on nothing. A slip's check is as it was. */
    const back = card ? (by === 'password' || typed ? '#sp-ident' : '#sp-bm') : undefined;
    if (by === 'password') {
      if (!typed) {
        S.message = 'Type the password printed on your ' + paper + '.';
        paint('#sp-ident');
        return Promise.resolve();
      }
      ident.password = typed;
    } else {
      const some = m || dd || y;
      if (some && !(m && dd && y) && !typed) {
        S.message = 'Choose the month, day and year you were born.';
        paint(card ? '#sp-bm' : undefined);
        return Promise.resolve();
      }
      if (m && dd && y) ident.birthday = y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
      if (typed) ident.student_number = typed;
      if (typed && S.data!.also_password && typed.length <= 16) ident.password = typed;
      if (!some && !typed && !(card && S.demo)) {
        S.message = 'Choose your birthday or type your student number.';
        paint(back);
        return Promise.resolve();
      }
    }
    S.message = '';
    const done = function (res: StudentRouteReply) {
      S.sending = false;
      if (res && res.ok && card) return card.ok(res);
      if (res && res.ok) {
        S.ident = ident;
        S.data!.parts = res.parts || [];
        S.data!.context = res.context || {};
        S.data!.check = null;
        S.part = 0;
        S.answers = {};
        loadDraft();
        S.screen = 'part';
        paint();
        window.scrollTo(0, 0);
        return;
      }
      const e = res && res.error;
      if (e === 'slip_locked' && !S.demo) markSlipLocked(S.code);
      if (e === 'wrong_identity') {
        const wrong = by !== 'password' ? 'wrong_identity' : card ? 'wrong_card_password' : 'wrong_password';
        S.message = MESSAGES[wrong] + triesLeftText(res.tries_left, paper);
      } else if (card && card.message) {
        // A card's refusals have the card's own words. One the function
        // gave stops the check; a call that never arrived can be tried again.
        S.message = card.message(res);
        if (card.stops(res)) S.screen = card.messageScreen;
      } else {
        S.message = messageFor(res);
        if (e !== 'network' && e !== 'busy') S.screen = card ? card.messageScreen : 'message';
      }
      paint(back);
      selectAnswer(back);
    };
    if (card) {
      S.sending = true;
      paint();
      return card.send(ident).then(done);
    }
    if (S.demo) {
      return Promise.resolve(done({ ok: true, parts: S.demoParts, context: S.demoContext }));
    }
    return Promise.resolve();
  }

  /* A clean state, handed to every screen file. */
  function reset() {
    if (S && !S.demo) (api as StudentPageFull).quizLetGo?.(); // a sign-out; an address changed isn't one (start)
    newTurn();
    S = freshState();
    share();
    return S;
  }

  function onClick(e: MouseEvent) {
    const el = (e.target as import('../types/strict/L1-09').EvTarget).closest('[data-act]');
    if (!el || !root.contains(el)) return;
    const act = el.dataset.act;
    if (act === 'notme') {
      S.screen = 'notme';
      paint();
    } else if (act === 'code-retry') {
      openCode(S.code, S.from);
    } else if (act === 'restart') {
      reset();
      try {
        history.replaceState(null, '', location.pathname);
      } catch (err) {
        /* fine */
      }
      paint('#sp-code');
    } else {
      files.forEach(function (f) {
        if (f.click) f.click(act, el as HTMLElement);
      });
    }
  }

  function onInput(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.id === 'sp-code') {
      S.typed = el.value;
      return;
    }
    if (el.id === 'sp-ident') {
      S.number = el.value;
      return;
    }
    files.forEach(function (f) {
      if (f.input) f.input(el);
    });
  }

  // A file chosen (s/send.js's camera and file buttons).
  function onChange(e: Event) {
    const el = e.target as HTMLInputElement;
    files.forEach(function (f) {
      if (f.change) f.change(el);
    });
  }

  function onSubmit(e: Event) {
    const form = (e.target as import('../types/strict/L1-09').EvTarget).closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const name = form.getAttribute('data-form');
    if (name !== 'code') {
      files.forEach(function (f) {
        if (f.submit) f.submit(name, form as HTMLElement);
      });
      return;
    }
    const input = form.querySelector('#sp-code') as HTMLInputElement | null;
    openCode(input ? input.value : '');
  }

  const ARROWS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  function onKeydown(e: KeyboardEvent) {
    // Arrow keys, Home and End choose within a set of choices.
    const t = e.target as import('../types/strict/L1-09').EvTarget | null;
    const group = t && t.getAttribute && t.getAttribute('role') === 'radio' && t.closest('[role="radiogroup"]');
    if (group && (ARROWS[e.key] || e.key === 'Home' || e.key === 'End')) {
      const radios = Array.prototype.slice.call(group.querySelectorAll('[role="radio"]'));
      const i = radios.indexOf(t);
      const n =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? radios.length - 1
            : (i + ARROWS[e.key] + radios.length) % radios.length;
      e.preventDefault();
      if (radios[n]) radios[n].click();
      return;
    }
    // Enter in "Another" adds it instead of submitting anything.
    if (
      e.key === 'Enter' &&
      e.target &&
      /-other$/.test((e.target as import('../types/strict/L1-09').EvTarget).id || '')
    ) {
      e.preventDefault();
      const add = (e.target as import('../types/strict/L1-09').EvTarget).parentNode.querySelector(
        '[data-act="other-add"]',
      );
      if (add) add.click();
    }
    // Enter in a card's Is This You? box answers it, as Yes, That's Me does.
    if (e.key === 'Enter' && e.target && (e.target as import('../types/strict/L1-09').EvTarget).id === 'sp-ident') {
      const yes = root.querySelector('[data-act="card-yes"]') as HTMLButtonElement | null;
      if (yes && !yes.disabled) {
        e.preventDefault();
        yes.click();
      }
    }
  }

  function start(el: HTMLElement, hash: string) {
    // Another address in the same tab: what was typed a moment ago is kept or sent first.
    draftNow();
    window.Writing?.lastWords();
    newTurn();
    root = el;
    S = freshState();
    share();
    root.addEventListener('click', onClick);
    root.addEventListener('input', onInput);
    root.addEventListener('submit', onSubmit);
    root.addEventListener('change', onChange);
    root.addEventListener('keydown', onKeydown);
    const h = String(hash || '').replace(/^#/, '');
    // A screen file's own address (app.js: #demo-card).
    const theirs = files.some(function (f) {
      return !!(f.start && f.start(h));
    });
    if (theirs) return;
    if (/^demo(-about)?$/i.test(h)) {
      S.demo = true;
      S.screen = 'loading';
      paint();
      loadDemoTemplates(function () {
        S.data = demoData(/about/i.test(h) ? 'about' : 'reflection') as StudentSlip;
        // The reflection asks who you are, as a real slip does (any answer
        // passes in Demo Mode); About Me shows the screen after the check.
        if (!/about/i.test(h) && S.data!.parts.length) {
          S.demoParts = S.data!.parts;
          S.demoContext = S.data!.context;
          S.data!.preview = slipParts(S.data!);
          delete (S.data as Partial<StudentSlip>).parts;
          delete S.data!.context;
          S.data!.check = 'identity';
        }
        S.screen = S.data!.parts || S.data!.check ? 'confirm' : 'start';
        paint();
      });
      return;
    }
    if (h) {
      openCode(decodeURIComponent(h));
      return;
    }
    paint();
  }

  /* The screen files load after this file, so the page starts once its
     scripts are read. A copy of index.html from before the split names only
     this file, and one from before student cards leaves out app.js and
     assignments.js: one that hasn't joined is fetched here by import() with its literal path (each is a module), one
     after the other in the page's order. One that fails is let go, as its tag's onerror was. */
  const SCREEN_FILES: Array<[string, () => Promise<unknown>]> = [
    ['questionnaire', () => import('./questionnaire.ts')],
    ['app', () => import('./app.ts')],
    ['assignments', () => import('./assignments.ts')],
  ];
  function whenScreensAreIn(done: () => void) {
    function fetchMissing() {
      const missing = SCREEN_FILES.filter(function (f) {
        return !files.some(function (g) {
          return g.file === f[0];
        });
      });
      if (!missing.length) return done();
      missing
        .reduce(function (before: Promise<unknown>, f) {
          return before.then(function () {
            return f[1]().catch(function () {});
          });
        }, Promise.resolve())
        .then(done);
    }
    if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', fetchMissing);
    else fetchMissing();
  }

  // A draft waiting on a pause is kept before the tab goes away.
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', draftNow);
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') draftNow();
    });
  }

  const app = typeof document !== 'undefined' && document.getElementById ? document.getElementById('app') : null;
  if (app && typeof app.addEventListener === 'function' && typeof location !== 'undefined') {
    whenScreensAreIn(function () {
      start(app as HTMLElement, location.hash);
      window.addEventListener('hashchange', function () {
        const h = location.hash.replace(/^#/, '');
        if (h && cleanCode(h) !== S.code) {
          root.replaceWith((root = root.cloneNode(false) as HTMLElement));
          start(root, location.hash);
        }
      });
    });
  }

  const api = {
    addScreens: addScreens,
    // What the screen files use.
    MESSAGES: MESSAGES,
    className: className,
    fmtDate: fmtDate,
    header: header,
    codeBox: codeBox,
    cleanCode: cleanCode,
    prettyCode: prettyCode,
    isCode: function (c: string) {
      return CODE_RE.test(c);
    },
    reset: reset,
    newTurn: newTurn,
    whileCurrent: whileCurrent,
    openCode: openCode,
    slipParts: slipParts,
    identityFields: identityFields,
    birthdayPickers: birthdayPickers,
    verifyIdentity: verifyIdentity,
    call: call,
    messageFor: messageFor,
    saveDraft: saveDraft,
    saveDraftSoon: saveDraftSoon,
    loadDraft: loadDraft,
    clearDraft: clearDraft,
    wipeCardDrafts: wipeCardDrafts,
    demoData: demoData,
    loadDemoTemplates: loadDemoTemplates,
    paint: paint,
    whenFree: whenFree,
    later: later,
    listScroll: listScroll,
    paintKeepingCaret: paintKeepingCaret,
    grow: StudentGrowBox.grow,
    _test: {
      growAll: StudentGrowBox.growAll,
      freshState: freshState,
      render: render,
      demoData: demoData,
      cleanCode: cleanCode,
      start: start,
      whenScreensAreIn: whenScreensAreIn,
      state: () => S,
      screens: () => Object.keys(SCREENS),
    },
  };
  return api;
})();

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  StudentPage: { get: () => StudentPage, set: value => (StudentPage = value) },
});
