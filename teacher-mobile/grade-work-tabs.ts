// @ts-check
/* grade-work-tabs.ts — one student's work on the grading screen: a tab for each piece. */

import { Grading, _assessmentById } from './grade-shared.ts';
import type { GradeSwiperStudent } from './grade-shared.ts';

const MC = window.MComponents;

// html-safe: titles go through MC.esc; ids are ours
export function _studentTabsHtml(cid: string, st: FvStudent) {
  var first = displayNameFirst(st) || displayName(st);
  return (
    '<div class="m-work-tabs" role="tablist" aria-label="' +
    MC.esc(first + '\u2019s work to grade') +
    '">' +
    (Grading._student as GradeSwiperStudent).aids
      .map(function (aid, i) {
        var a = _assessmentById(cid, aid);
        if (!a) return '';
        var on = aid === Grading._swiperAid;
        var tail = '';
        if ((Grading._student as GradeSwiperStudent).kinds[i] === 'notin')
          tail = ' \u00b7 ' + (getAssignmentStatus(cid, st.id, aid) === 'NS' ? 'Missing' : 'Not In');
        return (
          '<button type="button" role="tab" class="m-work-tab' +
          (on ? ' m-work-tab-on' : '') +
          '" aria-selected="' +
          on +
          '" data-action="m-grade-student-piece" data-aid="' +
          aid +
          '">' +
          MC.esc(a.title + tail) +
          '</button>'
        );
      })
      .join('') +
    '</div>'
  );
}
