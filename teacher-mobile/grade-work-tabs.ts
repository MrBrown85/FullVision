// @ts-check
/* grade-work-tabs.ts — one student's work on the grading screen: a tab for each piece. */

import { html } from '../shared/html.ts';
import { firstNameOf, Grading, type GradeSwiperStudent, pieceAt, studentAt } from './grade-shared.ts';
import { isMissing } from './grade-work-in.ts';

export function _studentTabsHtml(cid: string, sid: string) {
  const { aids, kinds } = Grading._student as GradeSwiperStudent;
  const tabs = aids.map((aid, i) => {
    const a = pieceAt(cid, aid);
    if (!a) return '';
    const on = aid === Grading._swiperAid;
    const tail = kinds[i] === 'notin' ? ' \u00b7 ' + (isMissing(cid, sid, aid) ? 'Missing' : 'Not In') : '';
    return html`<button type="button" role="tab" class="m-work-tab${on ? ' m-work-tab-on' : ''}" aria-selected="${String(on)}" data-action="m-grade-student-piece" data-aid="${aid}">${a.title}${tail}</button>`;
  });
  const label = firstNameOf(studentAt(cid, sid)) + '\u2019s work to grade';
  return String(html`<div class="m-work-tabs" role="tablist" aria-label="${label}">${tabs}</div>`);
}
