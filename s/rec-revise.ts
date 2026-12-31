// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-revise.js — Returned for Revision on the student's page (artboard 22; docs/plans/audio-submissions-plan.md,
   slice A4), behind the build flag `recordings`. Opened from the card on Assignments (RecCard, rc-revise).

   Each part shows its comments. Record Again opens the recording screens (s/rec.js, slice A2) on that part, and
   the take takes its place; leaving them comes back here. Edit opens Edit a Part (RecEdit, slice A3) once that
   exists. Send Again sends the recording as it stands and goes back to Assignments, where the card says
   Sent. A partner's part is theirs to redo. */
/** Fix and Send Again: a piece returned for revision, with the teacher's comments (S.rcr). */
export interface RecReviseState {
  aid: string;
  title: string;
  rec: Recording;
  urls: Record<string, string>;
  criteria: RecCriterion[];
  comments: RecComment[];
  sendBy: string;
  now: number;
  zone: string;
  msg: string;
  sheet?: string;
}

import type { StudentPageState } from './student.ts';
export const RecRevise = (function () {
  'use strict';
  let S: StudentPageState | null = null;

  const on = window.RecUi.on;

  /** Opens the screen on a piece returned for revision.*/
  function open(aid: string) {
    if (!S || !on()) return;
    const view = (StudentPage as StudentPageFull).viewOf ? (StudentPage as StudentPageFull).viewOf(S) : null;
    const piece = view && view.work.filter(x => x.id === aid)[0];
    Promise.all([window.RecData.load(aid), window.RecData.urls(aid), window.RecData.feedback(aid)]).then(function (
      got: [Recording, Record<string, string>, { comments: RecComment[]; criteria: RecCriterion[] }],
    ) {
      const rec = got[0];
      const by = (rec.revise && rec.revise.sendBy) || (piece && piece.revision && piece.revision.reviseBy) || '';
      const s = window.RecCardModel.split(got[2].comments);
      window.RecPlay.stop();
      S!.rcr = {
        aid: aid,
        title: (piece && piece.title) || rec.title || 'Your Recording',
        rec: rec,
        urls: got[1],
        criteria: got[2].criteria || [],
        comments: s.comments,
        sendBy: by,
        now: Date.now(),
        zone: window.RecCard.zone(),
        msg: '',
      };
      S!.screen = 'rec-revise';
      StudentPage.paint('#sp-rcr-title');
      if (window.scrollTo) window.scrollTo(0, 0);
    });
  }

  /** Back to Assignments, and the card is read again. */
  function leave() {
    window.RecPlay.stop();
    S!.rcr = null;
    S!.screen = 'assignments';
    window.RecCard.refresh();
    StudentPage.paint('.sp-segment-on');
  }

  /** Send Again.*/
  function send(H: RecReviseState) {
    window.RecPlay.stop();
    if (window.RecordingModel.uploading(H.rec.parts)) {
      H.msg = window.RecWords.say({ code: 'uploading' });
      return StudentPage.paint('#sp-rcr-title');
    }
    window.RecData.send(H.aid, {}).then(leave, function (err: Error) {
      H.msg = window.RecWords.say(err, 'The recording was not handed in. Check the internet connection and try again.');
      StudentPage.paint('#sp-rcr-title');
    });
  }

  /**
   * Record Again on a part, in the recording screens.
   **/
  function again(H: RecReviseState, id: string) {
    window.RecStudent.enter(H.aid, 'revise', function (R: RecScreen) {
      window.RecFlow.begin(S!, Object.assign(R, { replacing: id }), false);
    });
  }

  /**
   * Edit a Part, in A3's screens.
   **/
  function edit(H: RecReviseState, id: string) {
    const E = window.RecEdit;
    if (!E) return;
    window.RecStudent.enter(H.aid, 'revise', function (R: RecScreen) {
      R.step = 'home';
      R.sheet = id;
      E.open({ aid: H.aid, partId: id });
    });
  }

  function play(key: string) {
    const H = S!.rcr;
    const part = H!.rec.parts.filter((x: RecPart) => 'part:' + x.id === key)[0];
    if (part) window.RecPlay.toggle(key, () => window.RecPlay.oneSource(part, H!.urls));
  }

  function click(act: string, el: Element) {
    const H = S && S.screen === 'rec-revise' && S.rcr;
    if (!H || act.indexOf('rcr-') !== 0) return;
    const part = el.getAttribute('data-part') || '';
    if (act === 'rcr-back') return leave();
    if (act === 'rcr-send') return send(H);
    if (act === 'rcr-again') return again(H, part);
    if (act === 'rcr-edit') return edit(H, part);
    if (act === 'rcr-play') return play(el.getAttribute('data-key') || '');
  }

  // Leaving the recording screens that Record Again opened comes back here, not to Assignments.
  const RS = window.RecStudent;
  const baseExit = RS && RS.exit;
  if (baseExit) {
    RS.exit = function (list?: boolean) {
      const R = S && S.rec;
      const aid = R && R.from === 'revise' && on() ? R.aid : '';
      baseExit(list);
      if (aid) {
        window.RecCard.refresh();
        open(aid);
      }
    };
  }

  StudentPage.addScreens({
    file: 'rec-revise',
    render: { 'rec-revise': (state: StudentPageState) => (state.rcr ? window.RecReviseView.html(state.rcr) : '') },
    click: click,
    drawn: function (root: Element, state) {
      if (state.screen === 'rec-revise') window.RecPlay.apply(root);
    },
    share: function (state) {
      if (S && state !== S) window.RecPlay.stop();
      S = state;
    },
  });

  return { open: open };
})();

window.RecRevise = RecRevise; // bridge until the classic files that read it import it
