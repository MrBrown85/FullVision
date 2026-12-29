// @ts-check
/* grade-list-menu.ts — an assessment's ⋯ menu on the Grade tab's list. */

import { readAssessment } from '../data-api/assessments.ts';
import { readGradeUnits } from '../data-api/groups.ts';
import { type ClassId, type StudentId, toAssessmentId, toClassId } from '../data-api/ids.ts';
import { readReturnLists } from '../data-api/returns.ts';
import { readStudents } from '../data-api/students.ts';
import { takesWork } from '../data-api/waiting.ts';
import { _categoryName, _dayText, _notIn, _sentToGrade } from './grade-list-filters.ts';
import { MGradeQuiz } from './grade-quiz.ts';
import { _assessmentById } from './grade-shared.ts';

const MC = window.MComponents;

// "Logan F., Olivia M."
function _shortNames(classId: ClassId, sids: readonly StudentId[]) {
  return readStudents(classId, 'lastName')
    .filter(({ id }) => sids.includes(id))
    .map(({ shortName, lastName }) => shortName + (lastName ? ' ' + lastName.charAt(0) + '.' : ''))
    .join(', ');
}
/* The ⋯ on a row: Grade the N Waiting (from the first waiting), Add
       Work for the N Not In (the not-in pile, S7-F3), Work Wall (S14-F1,
       shared/work-wall.js) and Grade Everyone (the whole class, in roster
       order). */
// The row menu's icons (paths inside a 24-unit box).
var _MENU_ICONS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  pencil: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
  scan: '<path d="M7 3h7l4 4v14H7z"/><path d="M4 12h16"/>',
};
export function openRowMenu(cid: string, aid: string, from: HTMLElement | null | undefined) {
  var classId = toClassId(cid);
  var id = toAssessmentId(aid);
  var a = readAssessment(classId, id);
  if (!a || MGradeQuiz.menu(cid, _assessmentById(cid, aid)!)) return;
  var takes = takesWork(classId, id);
  var waiting = takes ? (readReturnLists(classId, id)?.toGrade ?? []) : [];
  var students = readStudents(classId, 'lastName');
  // no "27/27 graded" count (Colin, Dec 6 2026, the grey text audit)
  var meta = [_categoryName(classId, a), _dayText(a.assigned)].filter(Boolean);
  var firstSt = students.find(st => st.id === waiting[0]);
  var notIn = _notIn(classId, id);
  // Split a Scan is offered where the computer offers Add Work for the Class: someone hands in their own.
  var units = readGradeUnits(classId, id);
  var splits = a.scoring !== 'dibels' && (!units || units.some(unit => !unit.group));
  var item = function (attrs: string, title: string, sub: string, action: string | null, icon: string) {
    return (
      '<button type="button" class="m-tg-menu-item" data-action="' +
      (action || 'm-grade-assess') +
      '" data-aid="' +
      id +
      '"' +
      attrs +
      '><span class="m-tg-menu-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
      (_MENU_ICONS as Record<string, string>)[icon] +
      '</svg></span><span class="m-tg-menu-text"><span class="m-tg-menu-title">' +
      MC.esc(title) +
      '</span><span class="m-tg-menu-sub">' +
      MC.esc(sub) +
      '</span></span></button>'
    );
  };
  // html-safe: every text goes through MC.esc in item() or here; ids are ours
  MC.presentSheet(
    '<div class="m-tg-menu m-tg-action" role="dialog" aria-label="' +
      MC.esc(a.title) +
      '"><div class="m-tg-action-card"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
      MC.esc(a.title) +
      '</div><div class="m-tg-menu-sub">' +
      MC.esc(meta.join(' · ')) +
      '</div></div>' +
      (waiting.length
        ? item(
            ' data-only="tograde"',
            'Grade the ' + _sentToGrade(classId, id) + ' Waiting',
            firstSt ? 'Starts with ' + firstSt.name : '',
            null,
            'check',
          )
        : '') +
      (notIn.length
        ? item(
            ' data-sid="' + notIn[0] + '"',
            'Add Work for the ' + notIn.length + ' Not In',
            _shortNames(classId, notIn),
            'm-add-work',
            'camera',
          )
        : '') +
      (window.MSplitScan && splits
        ? item('', 'Split a Scan', 'One PDF of everyone’s pages', 'm-split-scan', 'scan')
        : '') +
      (window.WorkWall && takes ? item('', 'Work Wall', 'Everyone’s work side by side', 'm-work-wall', 'grid') : '') +
      item('', 'Grade Everyone', 'All ' + students.length + ', in roster order', null, 'pencil') +
      // Cancel is a card of its own (the board "Grade Tab, Row Menu").
      '</div><button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
      '</div>',
    { action: true },
  );
}
