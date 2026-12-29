// @ts-check
/* grade-screen.ts — the grading screen: its cards, the progress line, and which card is on screen.
   MGradeLook is read as the global, not imported, so a test that loads it afresh is the one told. */

import { Grading, _assessmentById, _holdsGrades } from './grade-shared.ts';
import { _cardReturnIds, _swiperUnits } from './grade-units.ts';
import { _fitCritComments, _renderStudentCard } from './grade-card.ts';
import { _returnBarHtml, _syncReturnBar } from './grade-return-bar.ts';
import { _studentTabsHtml } from './grade-work-tabs.ts';

const MC = window.MComponents;

// Draw the swiper's cards and the progress line again in place, on the same card.
export function _redrawSwiper(cid: string, aid: string) {
  var swiper = document.getElementById('m-swiper');
  var strip = document.getElementById('m-grade-progress');
  if (!swiper || !strip) return;
  var idx = Grading._currentIdx;
  var tmp = document.createElement('div');
  // html-safe: renderSwiper escapes its text (see _renderStudentCard)
  tmp.innerHTML = renderSwiper(cid, aid, { keep: true });
  // html-safe: copied from the checked renderSwiper markup above
  swiper.innerHTML = (tmp.querySelector('#m-swiper') as HTMLElement).innerHTML;
  // html-safe: copied from the checked renderSwiper markup above
  strip.innerHTML = (tmp.querySelector('#m-grade-progress') as HTMLElement).innerHTML;
  _fitCritComments(swiper);
  var total = strip.querySelectorAll('.m-prog-seg').length;
  jumpToStudent(Math.min(idx, total - 1), true);
  MGradePhotos.hydrate(swiper, cid); // after the jump: the cards round the one on screen
}
// opts.only 'tograde': the students whose work waits, as it is now (S7-F2).
export function renderSwiper(cid: string, aid: string, opts?: PhoneSwiperOpts | null) {
  Grading._swiperCid = cid;
  Grading._swiperAid = aid;
  var assessments = getAssignedAssessments(cid);
  var assessment = assessments.find(function (a: FvAssessment) {
    return a.id === aid;
  });
  if (!assessment) return '<div class="m-screen"><div class="m-empty">Assessment not found</div></div>';
  // A redraw in place (opts.keep) keeps the students it had.
  if (!(opts && opts.keep && Grading._onlyAid === aid)) {
    Grading._onlyAid = null;
    Grading._onlyIds = null;
    Grading._onlyOrdered = false;
    Grading._student = null;
  }
  // A grading screen opened afresh shows each not-in card's criteria collapsed.
  if (!(opts && (opts.keep || opts.pinned))) Grading._paperOpen = {};
  if (opts && opts.student) {
    // The student's pieces: the list given (a piece shown after another),
    // or their To Grade list now. A piece no longer on it opens as usual.
    var stuSid = opts.student;
    var aids = opts.aids;
    var kinds = opts.kinds;
    if (!Array.isArray(aids) || !Array.isArray(kinds) || aids.length !== kinds.length) {
      var rows = MGradePhotos.studentList(cid, stuSid) as { a: FvAssessment; kind: string }[];
      aids = rows.map(function (r: { a: FvAssessment; kind: string }) {
        return r.a.id;
      });
      kinds = rows.map(function (r: { a: FvAssessment; kind: string }) {
        return r.kind;
      });
    }
    var known = getStudents(cid).some(function (x: FvStudent) {
      return x.id === stuSid;
    });
    if (known && aids.indexOf(aid) !== -1) {
      Grading._student = { cid: cid, sid: stuSid, aids: aids.slice(), kinds: kinds.slice() };
      Grading._onlyAid = aid;
      Grading._onlyIds = [stuSid];
    }
  }
  if (opts && opts.only === 'tograde') {
    // Drawn again (opts.pinned): the students it had, though one graded since no longer waits.
    var waiting = opts.pinned || MGradePhotos.toGrade(cid, assessment);
    if (waiting.length) {
      Grading._onlyAid = aid;
      Grading._onlyIds = waiting as string[];
    }
  }
  // The Work Wall's Grade in This Order (S14): these students, in this order.
  if (opts && Array.isArray(opts.ids) && !opts.student && opts.only !== 'tograde') {
    var inClass = {} as Record<string, boolean>;
    getStudents(cid).forEach(function (x: FvStudent) {
      inClass[x.id] = true;
    });
    var ordered = opts.ids.filter(function (id: string, i: number) {
      return inClass[id] && (opts.ids as string[]).indexOf(id) === i;
    });
    if (ordered.length) {
      Grading._onlyAid = aid;
      Grading._onlyIds = ordered;
      Grading._onlyOrdered = true;
    }
  }

  var units = _swiperUnits(cid, assessment);
  Grading._drawn = { cid: cid, aid: aid, units: units };
  var students = units.map(function (u: PhoneGradeUnit) {
    return u.st;
  });
  var allScores = getScores(cid);
  Grading._currentIdx = 0;
  Grading._caughtUp = false;

  var stuSt = Grading._student ? students[0] : null;
  // The top bar names the card on screen, its name opens the class list,
  // and ⋯ holds what a card rarely needs (teacher-mobile/grade-look.js).
  var bar = MGradeLook.bar(cid, aid, units, !!stuSt);
  var nav = MC.navBar({
    id: 'grade-swiper',
    title: stuSt ? displayName(stuSt) : bar.title || assessment.title,
    titleAction: bar.titleAction,
    backLabel: stuSt ? displayNameFirst(stuSt) || displayName(stuSt) : 'Grade',
    backIconOnly: true,
    // The sync dot is the only place sync problems show, so the grading
    // screen carries it too.
    rightHTML: MC.syncDot() + bar.more,
  });

  // The progress line: a segment for each card, dark once graded, blue for
  // the one on screen. Nothing in it is a control; the class list (the
  // name in the bar) is how a teacher goes to a student. One student's
  // work has a tab for each piece instead, and keeps the line hidden for
  // the card count.
  var progress =
    '<div class="m-grade-progress" id="m-grade-progress" aria-hidden="true"' + (stuSt ? ' hidden' : '') + '>';
  students.forEach(function (st: FvStudent, idx: number) {
    var isGraded = (allScores[st.id] || []).some(function (s: FvScoreEntry) {
      return s.assessmentId === aid && isScoreEntered(assessment, s);
    });
    progress +=
      '<span class="m-prog-seg' +
      (idx === 0 ? ' is-current' : '') +
      (isGraded ? ' is-graded' : '') +
      '" data-sid="' +
      st.id +
      '"></span>';
  });
  progress += '</div>';
  if (stuSt) progress += _studentTabsHtml(cid, stuSt);

  var allStatuses = getAssignmentStatuses(cid);
  var swiper = '<div class="m-swiper" id="m-swiper">';
  students.forEach(function (st: FvStudent, idx: number) {
    swiper += _renderStudentCard(cid, st, assessment, allScores, allStatuses, units[idx]);
  });
  swiper += '</div>';

  return (
    '<div class="m-screen m-screen-hidden" id="m-screen-grade-swiper">' +
    nav +
    progress +
    swiper +
    _returnBarHtml(cid, assessment, units, 0) +
    '</div>'
  );
}
/* The card to open a To Return row on: the first with a draft. */
export function jumpToFirstDraft(cid: string, aid: string) {
  if (!_holdsGrades(cid)) return;
  var a = _assessmentById(cid, aid);
  if (!a) return;
  var idx = _swiperUnits(cid, a).findIndex(function (unit: PhoneGradeUnit) {
    return GraderWork.draftsIn(cid, aid, _cardReturnIds(unit)).length > 0;
  });
  if (idx > 0) jumpToStudent(idx, true);
}
// The card the cards have scrolled to becomes the one on screen.
export function _noteScroll(swiper: HTMLElement) {
  var idx = Math.round(swiper.scrollLeft / swiper.clientWidth);
  if (Grading._jumpTo !== null) {
    if (idx === Grading._jumpTo) Grading._jumpTo = null;
    return;
  }
  var total = document.querySelectorAll('#m-grade-progress .m-prog-seg').length;
  if (idx !== Grading._currentIdx && idx >= 0 && idx < total) {
    Grading._currentIdx = idx;
    _updateCurrentSeg(idx);
    _noteCard(idx);
    _syncReturnBar(true);
  }
}
// `instant` lands on the student with no scroll animation.
export function jumpToStudent(idx: number, instant?: boolean) {
  var swiper = document.getElementById('m-swiper');
  if (!swiper) return;
  clearTimeout(Grading._jumpTimer as number);
  Grading._jumpTo = instant ? null : idx;
  if (!instant)
    Grading._jumpTimer = setTimeout(function () {
      Grading._jumpTo = null;
      _noteScroll(swiper as HTMLElement);
    }, 1000);
  swiper.scrollTo({ left: idx * swiper.clientWidth, behavior: instant ? 'auto' : 'smooth' });
  Grading._currentIdx = idx;
  _updateCurrentSeg(idx);
  _noteCard(idx);
  _syncReturnBar();
}
function _updateCurrentSeg(idx: number) {
  document.querySelectorAll('#m-grade-progress .m-prog-seg').forEach(function (seg, i) {
    seg.classList.toggle('is-current', i === idx);
  });
}
function _noteCard(idx: number) {
  MGradeLook.show(idx);
}
