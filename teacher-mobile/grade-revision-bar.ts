// @ts-check
/* grade-revision-bar.ts — what the grading screen's bottom bar says about a revision. */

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

// "Tue, Nov 10" for a 'YYYY-MM-DD'.
function _reviseByText(day: string | null | undefined) {
  var d = parseLocalDate(String(day || ''));
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
// html-safe: fixed labels; dates through MC.esc; ids are ours or escaped
export function _revisionBarParts(
  cid: string,
  a: FvAssessment,
  unit: PhoneGradeUnit,
  area: PhoneReturnArea,
  parts: PhoneBarParts,
) {
  var ids = ' data-sid="' + unit.st.id + '" data-aid="' + a.id + '"';
  if (area.revise) {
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
  var r = area.revision;
  if (!r) return parts;
  var state = parts.state;
  if (area.kind === 'revising') {
    state =
      '<span class="m-revising-mark">Revising</span><span class="m-grade-return-text">' +
      MC.esc('Returned for Revision' + (r.revise_by ? ' · Revise by ' + _reviseByText(r.revise_by) : '')) +
      '</span>';
  }
  if (Grading._revisionMsg) state += '<span class="m-grade-return-still">' + MC.esc(Grading._revisionMsg) + '</span>';
  return {
    state: state,
    lead:
      '<button type="button" class="m-grade-revise-btn" data-action="m-grade-revision-takeback"' +
      ids +
      ' data-id="' +
      MC.esc(r.id) +
      '"' +
      (Grading._revisionBusy ? ' disabled' : '') +
      '>' +
      (Grading._revisionBusy ? 'Taking Back…' : 'Take Back') +
      '</button>',
    act: parts.act,
  };
}
