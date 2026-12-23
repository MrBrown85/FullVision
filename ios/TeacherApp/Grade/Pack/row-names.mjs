// The four small helpers teacher-mobile/grade-group-row-back.ts reads from the page's group rows, without the page.
import { first, studentOf } from './parts.mjs';

export const groupPiece = (cid, aid) => (getAssessments(cid) || []).find(a => a.id === aid);
export const rowName = (cid, a, row) => (scoreKeyInfo(cid, a, row) || {}).label || '';
export const notLoaded =
  'The rubric for this piece has not loaded yet, so nothing was changed. Try again in a moment.';

window.MGroupRows = { rowName, _a: groupPiece, _st: studentOf, _first: first };
