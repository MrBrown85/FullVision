/* What a student's work shows overall, and how a comment prints a piece's mark. */
import { isProficient } from '../../layer/grades/scale.ts';
import { percentText } from '../../layer/grades/words.ts';
import { commentSource } from '../comment-source.ts';
import { tenths, word } from './words.ts';

/* The picture of the term that picks an opening: early with no levels to
   compare; challenge when any competency is Developing or Emerging now;
   strong when one is Extending or more rose than fell; else steady. */
export function pictureOf(comps: CbComp[]) {
  const withLevels = comps.filter(function (c) {
    return c.start > 0 && c.now > 0;
  });
  if (!withLevels.length) return 'early';
  const nowWords = withLevels.map(function (c) {
    return word(c.now);
  });
  if (
    nowWords.some(function (w) {
      return w === 'Developing' || w === 'Emerging';
    })
  )
    return 'challenge';
  const rises = withLevels.filter(function (c) {
    return tenths(c.now) > tenths(c.start);
  }).length;
  const drops = withLevels.filter(function (c) {
    return tenths(c.now) < tenths(c.start);
  }).length;
  return nowWords.indexOf('Extending') >= 0 || rises > drops ? 'strong' : 'steady';
}

/* What the assessed work shows overall, from the overall level. */
const EVIDENCE = {
  solid: 'a good understanding of the course material',
  growing: 'progress toward understanding the key concepts',
};

/* The mark a comment prints beside a piece of work, as the class shows
   it; in a Letter class, points work prints its own % (points
   earned out of possible), the same number the gradebook works
   out, never its level as a %. */
export function workMark(f: CbFacts, w: CbWork | null | undefined): string {
  if (!w) return '';
  if (f.grade && f.grade.mode === 'letter' && w.pct != null) return percentText(w.pct);
  return commentSource().mark(f.cid, w.v);
}

export function evidenceOf(f: CbFacts) {
  if (!f.work.length) return '';
  return isProficient(f.overall) ? EVIDENCE.solid : EVIDENCE.growing;
}
