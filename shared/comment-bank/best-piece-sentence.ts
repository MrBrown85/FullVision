/* The sentence about a student's best piece. */
import { CommentLint } from '../comment-lint.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';
import { workTitle } from './words.ts';

/* The teacher's Note for the Report as the sentence uses it: one line,
   its first letter lower case when it starts a plain word ("Linked" →
   "linked"), no closing period (the sentence adds its own). A note that
   does not start with a past-tense verb (CommentLint.startsPastTense:
   "clear graphs and a careful method") is left out, so the sentence
   takes its no-note form; the grader's card says why. */
export function reportNoteText(note: unknown) {
  let t = String(note || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '');
  if (!t) return '';
  if (!CommentLint.startsPastTense(t)) return '';
  if (/^[A-Z][a-z]/.test(t)) t = t.charAt(0).toLowerCase() + t.slice(1);
  return t;
}

/* The note as the {bestNote} slot: reportNoteText, without a closing ! ?
   or …, since the frame ends the sentence itself. */
export function noteSlot(note: unknown) {
  return reportNoteText(note).replace(/[!?…\s]+$/, '');
}

/* "{His} best piece was “{title}”, where {he} {note}." With no note:
   "{His} best piece was “{title}.”", or with the skill the piece shows
   (o.skill, bestPieceSkillOf): "{His} best piece was “{title},” which
   shows {he} can {skill}." A title's own ? or ! stays inside the
   quotes; the period ends inside the closing quote, any comma after it.
   As tokens for the realiser, so the name moves to it when it comes
   first. o: { title, note }. null with no title. */
export function bestPieceTokens(o: CbBestPiece) {
  o = o || {};
  const title = workTitle(o.title);
  if (!title) return null;
  const note = reportNoteText(o.note);
  const piece = { value: title, title: true };
  if (!note && o.skill)
    return ([{ ref: 'poss' }, ' best piece was ', piece, ', which shows ', { ref: 'subj' }] as CbTok[]).concat(
      R.tokens(' can ' + o.skill + '.'),
    );
  if (!note) return [{ ref: 'poss' }, ' best piece was ', piece, '.'];
  return [
    { ref: 'poss' },
    ' best piece was ',
    piece,
    ', where ',
    { ref: 'subj' },
    ' ' + note + (/[!?…]$/.test(note) ? '' : '.'),
  ];
}

/* The best-piece sentence where it usually sits, after the first: the
   student's pronouns, they/them when none are on file. o: { title, note,
   name, pronouns, onFile }. '' with no title. */
export function bestPieceSentence(o: CbBestPiece) {
  o = o || {};
  const toks = bestPieceTokens(o);
  return toks ? R.render(toks, { name: o.name, p: o.pronouns, onFile: !!o.onFile }, { named: true }) : '';
}
