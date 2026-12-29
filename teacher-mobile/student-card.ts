// @ts-check
/* student-card.js — the Students card (docs/status/phone-new-look.md, L5):
   the student's My Learning, drawn as the board "Tweak Students" has it.

   One card: the name (a tap for All Students), the overall level in words
   with four bars up to it (a Letter class shows its letter, no bars),
   + Observe and Profile, To Grade, To Return, then the five newest pieces
   with a result and All N Pieces. No mark for a piece the student has not
   opened yet (Colin, Nov 27 2026: the blue dots took up attention for nothing
   the teacher acts on). The card's list scrolls inside it; tab-students.js
   says "More Below" when it runs past the bottom.

   Every tap is one the app already answers: m-all-students,
   m-obs-quick-menu, m-student-detail, m-assess-grade, m-card-return.
   Grades are worded only by the data layer (data-api/grades.ts), and the
   level and what is To Return by the iPhone card's own rules
   (features/student/model/phoneShared.ts). */
import { type Assessment, readAssessments, readNewestFirst } from '../data-api/assessments.ts';
import { readCellShown } from '../data-api/grades.ts';
import { type ClassId, type StudentId, toClassId } from '../data-api/ids.ts';
import { readStudents, type Student } from '../data-api/students.ts';
import { draftsOf, standingOf } from '../features/student/model/phoneShared.ts';
import { formatPoints } from '../shared/constants.ts';

/** The letters of their picture: the first of the name they go by, and of the last name. */
export function initialsOf(st: Student): string {
  var first = st.firstName || st.shortName !== st.lastName ? st.shortName : '';
  return (first.charAt(0) + st.lastName.charAt(0)).toUpperCase();
}

export const MStudentCard = (function () {
  'use strict';

  var W = window;
  var WORK_ROWS = 5;

  function esc(s: string) {
    return W.MComponents.esc(s);
  }
  var CHEVRON =
    '<svg class="m-sc-chev" width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5"/></svg>';

  // The overall grade as My Learning shows it: the level's word and four
  // bars up to it; a Letter class shows its letter and no bars.
  // html-safe: the word goes through esc; the rest is fixed markup
  function _levelHtml(classId: ClassId, sid: StudentId) {
    var standing = standingOf(classId, sid);
    if (!standing) return '';
    var bars = '';
    if (standing.bars > 0)
      for (var i = 1; i <= 4; i++)
        bars +=
          '<span class="m-sc-bar' +
          (i <= standing.bars ? ' is-on' : '') +
          (i === standing.bars ? ' is-now' : '') +
          '"></span>';
    return (
      '<div class="m-sc-level l' +
      standing.level +
      // The word alone, as the student's My Learning headline has it: no line over it (Colin, Dec 6 2026).
      '"><span class="m-sc-at"><span class="m-sc-word">' +
      esc(standing.word) +
      '</span></span>' +
      (bars ? '<span class="m-sc-bars" aria-hidden="true">' + bars + '</span>' : '') +
      '</div>'
    );
  }

  /* A piece's result as a short pill: the class's level wording, the score
     out of its points, Complete, Missing or Excused. null with none. */
  function _result(classId: ClassId, sid: StudentId, a: Assessment) {
    var cell = readCellShown(classId, sid, a.id);
    if (cell.kind === 'missing') return { text: 'Missing', tone: 'miss' };
    if (cell.kind === 'excused') return { text: 'Excused', tone: 'none' };
    if (cell.kind === 'complete') return { text: 'Complete', tone: '3' };
    if (cell.kind === 'incomplete') return { text: 'Incomplete', tone: '1' };
    if (cell.kind === 'points')
      return { text: cell.text + ' / ' + formatPoints(cell.outOf || a.outOf || 100), tone: String(cell.level) };
    if (cell.kind === 'level') return { text: cell.text, tone: String(cell.level) };
    // A reading benchmark's word is no level: it stays grey here.
    if (cell.kind === 'dibels' && cell.text !== '—') return { text: cell.text, tone: '0' };
    return null;
  }

  /* ── To Return ───────────────────────────────────────────────────
     In a class that holds grades until they are returned, the card lists
     the student's drafts: the work, the Draft mark, the grade and "Cece
     can’t see it yet", and Return. None in any other class. */
  // html-safe: the title and the line go through esc; ids are escaped
  function _toReturnHtml(classId: ClassId, st: Student) {
    // By day alone, as the Grade tab lists them: two of one day keep the class's own order.
    var byDay = readAssessments(classId)
      .slice()
      .sort(function (a, b) {
        return b.assigned.localeCompare(a.assigned);
      });
    var drafts = draftsOf(classId, st, byDay);
    if (!drafts.length) return '';
    return (
      '<div class="m-scard-return"><div class="m-scard-return-head">To Return</div>' +
      drafts
        .map(function (a) {
          return (
            '<div class="m-scard-return-row"><div class="m-scard-return-body">' +
            '<div class="m-scard-return-title">' +
            esc(a.title) +
            '</div>' +
            '<div class="m-scard-return-sub"><span class="m-draft-mark">Draft</span><span class="m-scard-return-text">' +
            esc(a.line) +
            '</span></div></div>' +
            '<button type="button" class="m-return-btn" data-action="m-card-return" data-sid="' +
            esc(st.id) +
            '" data-aid="' +
            esc(a.id) +
            '" aria-label="' +
            esc('Return, ' + a.title) +
            '"><span>Return</span></button></div>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* The pieces with a result, newest first. */
  function _pieces(classId: ClassId, sid: StudentId) {
    return readNewestFirst(classId).flatMap(function (a) {
      var r = _result(classId, sid, a);
      return r ? [{ a: a, r: r }] : [];
    });
  }

  /* The five newest pieces with a result, and the way to them all. */
  // html-safe: titles and results go through esc; ids are escaped
  function _workHtml(classId: ClassId, sid: StudentId) {
    var pieces = _pieces(classId, sid);
    var rows = pieces
      .slice(0, WORK_ROWS)
      .map(function (p) {
        return (
          '<button type="button" class="m-sc-row" data-action="m-assess-grade" data-sid="' +
          esc(sid) +
          '" data-aid="' +
          esc(p.a.id) +
          '">' +
          '<span class="m-sc-row-title">' +
          esc(p.a.title) +
          '</span><span class="m-sc-pill t' +
          p.r.tone +
          '">' +
          esc(p.r.text) +
          '</span>' +
          CHEVRON +
          '</button>'
        );
      })
      .join('');
    if (!rows) return '';
    return (
      '<div class="m-sc-work">' +
      rows +
      (pieces.length > WORK_ROWS
        ? '<button type="button" class="m-sc-row m-sc-all" data-action="m-student-detail" data-sid="' +
          esc(sid) +
          '"><span class="m-sc-row-title">All ' +
          pieces.length +
          ' Pieces</span>' +
          CHEVRON +
          '</button>'
        : '') +
      '</div>'
    );
  }

  /* The card. */
  // html-safe: names, titles and results go through esc; ids are escaped; the To Grade box is built (escaped) by grade-photos.js
  function render(row: { id: string }, cid: string) {
    var classId = toClassId(cid);
    var st = readStudents(classId, 'lastName').find(function (each) {
      return each.id === row.id;
    });
    if (!st) return '';
    var boxes =
      (W.MGradePhotos ? W.MGradePhotos.studentListHtml(cid, { id: st.id } as FvStudent) : '') +
      _toReturnHtml(classId, st);
    return (
      '<div class="m-scard">' +
      // The name row is the chooser: the one way to the class list.
      '<button type="button" class="m-sc-who" data-action="m-all-students" aria-haspopup="dialog"><span class="m-sc-avatar" style="background:' +
      W.MComponents.avatarColor(st.id) +
      '">' +
      esc(initialsOf(st)) +
      '</span><span class="m-sc-name">' +
      esc(st.name) +
      '</span>' +
      '<svg width="12" height="18" viewBox="0 0 12 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6.5l4-4 4 4M2 11.5l4 4 4-4"/></svg></button>' +
      _levelHtml(classId, st.id) +
      '<div class="m-sc-acts"><button type="button" class="m-sc-observe" data-action="m-obs-quick-menu" data-sid="' +
      esc(st.id) +
      '">+ Observe</button><button type="button" class="m-sc-profile" data-action="m-student-detail" data-sid="' +
      esc(st.id) +
      '">Profile</button></div>' +
      '<div class="m-sc-list"><div class="m-sc-scroll">' +
      (boxes ? '<div class="m-sc-boxes">' + boxes + '</div>' : '') +
      _workHtml(classId, st.id) +
      '</div></div></div>'
    );
  }

  return { render: render };
})();

window.MStudentCard = MStudentCard; // bridge until the classic files that read it import it
