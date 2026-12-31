// @ts-check
/* grade-revision-bar.ts — what the grading screen's bottom bar says about a revision. */

import type { Assessment } from '../data-api/assessments.ts';
import { toClassId } from '../data-api/ids.ts';
import type { ReturnState } from '../data-api/returns.ts';
import { mayRevise, readRevision } from '../data-api/revisions.ts';
import { Grading } from './grade-shared.ts';

const MC = window.MComponents;

/* ── Revisions on the phone (S11-F1, the board "Phone: Return for
       Revision") ──────────────────────────────────────────────────────
       In a class whose revisions are on (Demo Mode, the build switch and
       Send Work), on one student's own card: For Revision beside Return and
       Next opens the Return for Revision sheet (What to Fix, Revise By,
       which criterion, and the grade kept until the new version replaces
       it; the board's Hide is left out, Colin, Nov 11). While the revision
       is out the bar says so, with Take Back. Each answer acts only while
       the grading screen still shows the same class, piece and student, and
       the sheet's only while that sheet is still up. */

// html-safe: fixed labels; dates through MC.esc; ids are ours
export function _revisionBarParts(
  cid: string,
  a: Assessment,
  unit: PhoneGradeUnit,
  where: ReturnState | null,
  parts: PhoneBarParts,
) {
  const classId = toClassId(cid);
  const ids = ' data-sid="' + unit.st.id + '" data-aid="' + a.id + '"';
  if (mayRevise(classId, unit.st.id, a.id)) {
    return {
      state: parts.state,
      lead:
        '<button type="button" class="m-grade-revise-btn" data-action="m-grade-revision"' +
        ids +
        (Grading._revisionBusy ? ' disabled' : '') +
        '>For Revision</button>',
      act: parts.act,
    };
  }
  const out = !!where && where.stands === 'revising';
  const r = unit.view ? null : readRevision(classId, unit.st.id, a.id);
  const open = out || (!!where && (where.stands === 'revised' || (!!r && r.stands === 'grading')));
  if (!open) return parts;
  let state = parts.state;
  if (out) {
    state =
      '<span class="m-revising-mark">Revising</span><span class="m-grade-return-text">' +
      MC.esc('Returned for Revision' + (r && r.reviseBy ? ' · Revise by ' + r.reviseBy : '')) +
      '</span>';
  }
  if (Grading._revisionMsg) state += '<span class="m-grade-return-still">' + MC.esc(Grading._revisionMsg) + '</span>';
  return {
    state: state,
    lead:
      '<button type="button" class="m-grade-revise-btn" data-action="m-grade-revision-takeback"' +
      ids +
      (Grading._revisionBusy ? ' disabled' : '') +
      '>' +
      (Grading._revisionBusy ? 'Taking Back…' : 'Take Back') +
      '</button>',
    act: parts.act,
  };
}
