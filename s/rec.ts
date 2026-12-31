// @ts-check
/* rec.js — recordings on the student's page (docs/plans/audio-submissions-plan.md,
   slice A2), behind the build flag `recordings`. With it off, nothing here draws
   and the send screen is exactly as it was.

   A piece whose settings say it takes a recording gets, on Send Your Work, Record
   Here first (s/send.js asks chooseHtml). A press on it opens the `rec` screen:
   Record Here, Listen Back, Your Recording, a part's sheet, rename, send, Withdraw
   and the screens for things going wrong. When a recording is already started
   the piece opens on Your Recording (s/send.js asks `open`).

   The data is s/rec-data.js (RecData) and shared/recording-model.js; the sound
   is shared/audio-*.js. Choosing an audio file, pasting a link and editing a
   part are other slices: they add themselves at window.RecFile, RecLink and
   RecEdit, and the screens here show their buttons only once those exist.

   Demo Mode: #demo-card-rec, -rec-draft, -rec-partner, -rec-sent (and the other
   presets of RecData.presets) open the sample class with one more piece, "The
   Conscription Crisis", whose recording is the preset. */
import { esc } from '../shared/html.ts';
import { mayWipe } from './kept-sign-in.ts';
import type { StudentPageState } from './student.ts';
import type { RecLive, RecPending, RecTake, RecUpload } from './rec-flow.ts';
import type { RecEditState } from './rec-edit.ts';
import type { RecTrDone, RecTrView } from './rec-transcript.ts';

/** The recording screens' state: one per piece opened, kept at S.rec until the student leaves the recording. */
export interface RecScreen {
  aid: string;
  title: string;
  /** Where it was opened from: 'send' (Send Your Work) or 'list'. */
  from: string;
  /** Which screen of the recording flow is showing ('loading', 'home', 'record', 'listen', 'edit', 'error', ...). */
  step: string;
  /** Read by reload(); null only while step is 'loading', before any screen that uses it is drawn. */
  rec: Recording;
  /** Each part's address, by part id. */
  urls: Record<string, string>;
  uploads: RecUpload[];
  /** The part whose sheet is open, and the question the sheet is asking ('who', 'delete', ...). */
  sheet: string;
  sheetAsk?: string;
  renaming: string;
  msg: string;
  live: RecLive | null;
  take: RecTake | RecPending | null;
  /** What a call or a crash left, shown on Recording Stopped. */
  saved: RecTake | null;
  /** The part a new recording will replace. */
  replacing: string | null;
  micErr: string;
  edit?: RecEditState | null;
  tr?: RecTrDone | null;
  trv?: RecTrView | null;
  deviceId?: string;
  /** The Voice Memos tip was closed (s/rec-wide.ts). */
  vmClosed?: boolean;
  /** Choose a file: why one was refused. */
  fileNote?: { kind: string; size: number } | null;
  linkErr?: string;
  linkText?: string;
  linkFrom?: string;
  /** Who Spoke: the order shown, and the saves in flight. */
  whoOrder?: string[] | null;
  whoSave?: Promise<unknown>;
  gfilter?: 'mine' | 'all';
}

export const RecStudent = (function () {
  'use strict';
  let S: StudentPageState | null = null; // the page's state (s/student.js)
  let cache: RecListRow[] | null = null; // RecData.list(): which pieces take a recording
  let asking = false;
  let failed = false; // the list could not be read: asked again every five seconds until it is
  const DEMO_ID = 'demo-rec-1';

  function on() {
    const w = window;
    return !!(w.BuildFlags && w.BuildFlags.on('recordings') && w.RecData && w.RecordingModel);
  }

  function entry(id: string) {
    return (cache || []).filter(e => e.assessmentId === id)[0] || null;
  }

  /** Asks which pieces take a recording, once, and draws the screen again if it was waiting. */
  function warm(then?: () => void) {
    if (cache) return then && then();
    if (asking) return;
    asking = true;
    window.RecData.list().then(
      function (rows: RecListRow[]) {
        cache = rows || [];
        asking = false;
        failed = false;
        if (then) then();
        else if (S && S.screen === 'send') StudentPage.paintKeepingCaret(); // the note being typed keeps its caret
      },
      function () {
        cache = [];
        asking = false;
        if (!failed && S && S.screen === 'send') StudentPage.paintKeepingCaret(); // says it could not be read
        failed = true;
        // Asked again: now on Send Your Work, else the next time it is drawn (the list is left empty only until then).
        window.setTimeout(function () {
          if (asking || !failed) return;
          cache = null;
          if (S && S.screen === 'send') warm();
        }, 5000);
        if (then) then();
      },
    );
  }

  function takes(id: string) {
    const e = entry(id);
    return !!(e && e.settings && e.settings.takesRecording);
  }

  function paint(sel?: string) {
    StudentPage.paint(sel || '');
  }

  /** Takes a recording: the tick where the read carries it (s/send-ways.js), else the list.*/
  function takesPiece(p: SvPiece) {
    const W = window.SendWays;
    const k = W && W.kinds(p);
    return k ? on() && k.recording : takes(p.id);
  }

  /** Send Your Work's first choice, Record Here, for a piece that takes a recording (artboard 27), drawn from the
      tick at once; Add Link with it when Link is ticked. When the list cannot be read, one line says so and it
      is asked again.*/
  function chooseHtml(send: StudentSendJob, p: SvPiece) {
    if (!on() || !p || !p.send) return '';
    warm();
    const k = window.SendWays && window.SendWays.kinds(p);
    if (!takesPiece(p)) return '';
    const U = window.RecUi;
    return (
      '<section class="sp-rec-choose" aria-labelledby="sp-rec-how"><h2 class="sp-rec-ask-h" id="sp-rec-how">Choose How to Hand In</h2>' +
      '<button type="button" class="sp-rec-choice sp-rec-choice-primary" data-act="rec-start" data-piece="' +
      esc(p.id) +
      '">' +
      U.icon('mic', 30, 2) +
      'Record Here</button>' +
      U.hook('RecFile', 'choiceHtml', { aid: p.id, title: p.title }) +
      U.hook('RecLink', 'choiceHtml', { aid: p.id, title: p.title, kinds: k }) +
      (k
        ? '<p class="sp-send-hint sp-rec-list-note" role="status">' +
          (failed ? esc(window.RecWords.WORDS.list_failed) : '') +
          '</p>'
        : '') +
      '</section>'
    );
  }

  /** The piece's own words.*/
  function titleOf(id: string) {
    const v = (StudentPage as StudentPageFull).viewOf ? (StudentPage as StudentPageFull).viewOf(S!) : null;
    const p = v && v.work.filter(x => x.id === id)[0];
    return (p && p.title) || (entry(id) && entry(id).title) || 'Your Recording';
  }

  /** Reads the recording again, then draws.*/
  function reload(R: RecScreen) {
    return Promise.all([window.RecData.load(R.aid), window.RecData.urls(R.aid)]).then(
      function (got) {
        R.rec = got[0];
        R.urls = got[1];
        if (S && S.rec === R && S.screen === 'rec') paint();
      },
      function () {
        R.msg = 'The recording could not be opened. Check the internet connection and try again.';
        if (!R.rec) R.step = 'error';
        if (S && S.rec === R) paint();
      },
    );
  }

  /**
   * Opens the rec screen on a piece. `after(R)` says where it goes once loaded; the default is Your Recording.
   *
   */
  function enter(id: string, from: string, after?: (R: RecScreen) => void) {
    const R = {
      aid: id,
      title: titleOf(id),
      from: from,
      step: 'loading',
      rec: null!, // read next, by reload(); the screens that use it come after
      urls: {},
      uploads: [],
      sheet: '',
      renaming: '',
      msg: '',
      live: null,
      take: null,
      saved: null,
      replacing: null,
      micErr: '',
    };
    S!.rec = R;
    S!.screen = 'rec';
    paint('#sp-rec-title');
    if (window.scrollTo) window.scrollTo(0, 0);
    reload(R).then(function () {
      if (S!.rec !== R || R.step === 'error') return;
      if (after) return after(R);
      window.RecFlow.check(S!, R).then(function (found: boolean) {
        if (found || S!.rec !== R) return;
        R.step = 'home';
        paint('#sp-rec-title');
      });
    });
  }

  let through = ''; // a piece s/send.js is opening after this file let it through

  /**
   * s/send.js opening a piece: a recording already started, or one a call or a reload cut short, opens on its own screen. True when handled here.
   **/
  function open(id: string, replace: boolean, fallback: () => void) {
    if (!on() || replace) return false;
    if (through === id) {
      through = '';
      return false;
    }
    if (!cache) {
      warm(fallback);
      return true;
    }
    const e = entry(id);
    if (!e || !e.settings.takesRecording) return false;
    if (e.summary && e.summary.parts) {
      enter(id, 'list');
      return true;
    }
    const back = window.RecRecover;
    // A take the device kept, or else one the safety copy brings back (s/rec-recover.js).
    window.RecFlow.leftOver(S!, { aid: id, uploads: [] })
      .then((key: string) => key || (back ? back.restore(S!, { aid: id }) : ''))
      .then(function (key: string) {
        if (key) return enter(id, 'list');
        through = id;
        fallback();
      });
    return true;
  }

  /** The list asked again (the ticks changed, s/send-ways-held.js); Send Your Work is drawn again with it. */
  function refresh() {
    cache = null;
    if (on()) warm();
  }

  /** Leaves the recording screens: to Send Your Work if it was opened from there, else to the list. */
  function exit(list?: boolean) {
    const R = S && S.rec;
    window.RecPlay.stop();
    window.RecScript.stop();
    if (R && R.live) window.RecFlow.cancel(S!, R, true);
    const back = R && R.from === 'send' && S!.send && !list;
    S!.rec = null;
    cache = null;
    S!.screen = back ? 'send' : 'assignments';
    paint(back ? '#sp-send-title' : '.sp-segment-on');
    warm();
  }

  /** The finished screen: sent, with Withdraw while it can still be taken back.*/
  function doneHtml(R: RecScreen) {
    const U = window.RecUi;
    const M = window.RecordingModel;
    const rec = R.rec;
    return (
      '<section class="sp-send-center"><span class="sp-send-big sp-send-big-done" aria-hidden="true">' +
      U.icon('check', 40, 2.4) +
      '</span>' +
      '<h1 class="sp-send-title" id="sp-rec-title" tabindex="-1">Handed In</h1><p class="sp-send-piece">' +
      esc(R.title) +
      '</p>' +
      '<p class="sp-send-when">' +
      esc('Recording · ' + M.fmt(M.total(rec.parts)) + ' · ' + U.plural(rec.parts.length, 'Part', 'Parts')) +
      '</p>' +
      (rec.canUnsend ? U.btn('line', 'rec-unsend', 'undo', 'Withdraw') : '') +
      '<button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="rec-done">Back to Work</button></section>'
    );
  }

  function screen(R: RecScreen) {
    const L = window.RecListen;
    if (R.step === 'record') return window.RecRecord.html(R);
    if (R.step === 'listen') return L.listen(R);
    if (R.step === 'stopped') return L.stopped(R);
    if (R.step === 'mic') return L.mic(R);
    if (R.step === 'done') return doneHtml(R);
    if (R.step === 'edit' && window.RecEdit) return window.RecEdit.html(R);
    if ((R.step === 'link' || R.step === 'linkdone') && window.RecLink) return window.RecLink.html(R);
    if (R.step === 'home' && R.rec) return window.RecHome.html(R) + window.RecSheet.html(R);
    const U = window.RecUi;
    if (R.step === 'error') {
      return (
        U.nav({ back: 'rec-back', title: 'Your Recording' }) +
        '<div class="sp-rec-body"><p class="sp-send-msg sp-msg" role="alert">' +
        esc(R.msg) +
        '</p>' +
        U.btn('primary', 'rec-reload', 'redo', 'Try Again') +
        '</div>'
      );
    }
    return (
      U.nav({ back: 'rec-back', title: 'Your Recording' }) +
      '<p class="sp-rec-wait" role="status">Loading Recording…</p>'
    );
  }

  function render(state: StudentPageState) {
    const R = state.rec;
    if (!R) return '<main class="sp-main sp-main-center"><p class="sp-lead" role="status">Loading Page…</p></main>';
    return (
      '<main class="sp-main sp-rec">' +
      screen(R) +
      (state.demo && ['home', 'done', 'mic', 'error'].indexOf(R.step) >= 0
        ? '<p class="sp-fine">This is Demo Mode. Nothing is sent anywhere.</p>'
        : '') +
      '</main>' +
      (StudentPage as StudentPageFull).sendDialog(state) // Withdraw Work? (s/send.ts)
    );
  }

  /** A press, as the act's name says. */
  function click(act: string, el: Element) {
    if (act.indexOf('rec-') !== 0 || !S) return;
    if (act === 'rec-start') return start(el.getAttribute('data-piece') || '');
    const R = S.rec;
    if (!R || S.screen !== 'rec') return;
    window.RecPress(S, R, act, el);
  }

  /** Record Here, from Send Your Work.*/
  function start(id: string) {
    enter(id, 'send', function (R) {
      window.RecFlow.begin(S!, R, false);
    });
  }

  /** After every draw of a screen of this file.*/
  function drawn(root: Element) {
    const R = S && S.rec;
    if (window.RecGlide) window.RecGlide.drawn(root);
    if (on() && window.RecRecover) window.RecRecover.seen(S!);
    window.RecPlay.apply(S && S.screen === 'rec' ? root : null);
    if (!R || S!.screen !== 'rec') return window.RecScript.stop();
    window.RecRecord.drawn(R);
    if (R.step === 'home' && R.rec) {
      window.RecDrag.wire(
        root,
        (id, before) => window.RecActions.moveTo(R!, id, before),
        (id, dir) => window.RecActions.step(R!, id, dir),
      );
    }
  }

  /** What is left on this device when the student signs out: no recording of theirs stays for the next. With the safety
      copy, its unsent pieces are first handed to TakeSync, which keeps them for that student alone for 24 hours. */
  function wipe(old: StudentPageState) {
    const A = window.AudioRecorder;
    const mine = mayWipe(old);
    A?.pending?.().then((keys: string[]) =>
      keys.filter(k => k.indexOf('fvrec:') === 0 && mine(k.split(':')[1])).forEach(k => A.discard(k)),
    );
  }

  /** Demo Mode: #demo-card-rec[-preset] gives the sample class one more piece. `kind`: the hash after demo-card- */
  function demoStart(state: StudentPageState, kind: string) {
    const m = /^rec(?:-([a-z]+))?$/.exec(kind);
    state.demoRec = false;
    if (!m || !on()) return false;
    const preset = m[1] || 'none';
    window.RecData.demo(window.RecData.presets.indexOf(preset) < 0 ? 'none' : preset);
    state.demoRec = true;
    cache = null;
    return true;
  }

  /** The sample piece, for the sample class's list.*/
  function demoPiece(isoDay: (n: number) => string) {
    return {
      id: DEMO_ID,
      title: 'The Conscription Crisis',
      date: isoDay(-2),
      due_date: isoDay(5),
      tag_ids: ['demo-com'],
      unit: 'Unit 3: Canada at War',
      category: 'Projects',
      about: 'Tell the story of the conscription crisis in your own voice. Record it in parts, as long as you need.',
    };
  }

  window.addEventListener('keydown', function (e) {
    const R = S && S.screen === 'rec' && S.rec;
    if (!R || e.key !== 'Escape') return;
    if (R.sheet) window.RecActions.closeSheet(R);
    else if (R.renaming) {
      R.renaming = '';
      paint();
    }
  });

  StudentPage.addScreens({
    file: 'rec',
    render: { rec: render },
    click: click,
    submit: function (name: string) {
      if (name === 'rename' && S && S.rec) window.RecActions.saveName(S.rec);
    },
    drawn: drawn,
    share: function (state) {
      if (S && state !== S) {
        window.RecPlay.stop();
        window.RecScript.stop();
        if (S.rec && S.rec.live) window.RecFlow.clear(S.rec.live);
        cache = null;
        const clear = wipe.bind(null, S);
        if (on() && window.RecRecover) window.RecRecover.signOut(S).then(clear, clear);
        else clear();
      }
      S = state;
    },
  });

  return {
    on: on,
    chooseHtml: chooseHtml,
    open: open,
    exit: exit,
    reload: reload,
    paint: paint,
    enter: enter,
    demoStart: demoStart,
    demoPiece: demoPiece,
    DEMO_ID: DEMO_ID,
    takes: takes,
    entry: entry,
    refresh: refresh,
    takesPiece: takesPiece,
  };
})();

window.RecStudent = RecStudent; // bridge until the classic files that read it import it
