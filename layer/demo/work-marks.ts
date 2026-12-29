// What can be in the parts of a mark that are about a quiz or a revision, as fv.is_work_mark says
// (database/tables/087-is-work-mark.sql), for Demo Mode's server.
import type { Json } from '../change.ts';
import { fieldIn } from '../view.ts';

const isBetween = (put: Json | undefined, least: number, most: number): boolean =>
  typeof put === 'number' && put >= least && put <= most;

export const WORK_MARKS: Readonly<Record<string, (put: Json) => boolean>> = {
  assessed: put =>
    fieldIn(put, 'level') === undefined
      ? isBetween(fieldIn(put, 'points'), 0, 100)
      : fieldIn(put, 'points') === undefined && isBetween(fieldIn(put, 'level'), 1, 4),
  review: put => {
    const [reason, points] = [fieldIn(put, 'reason'), fieldIn(put, 'points')];
    if (reason === 'changed' || reason === 'answer') return isBetween(points, 0, 100);
    return (reason === 'right' || reason === 'out') && points === undefined;
  },
  remark: put => {
    const text = fieldIn(put, 'text');
    const isText = typeof text === 'string' && isBetween(Array.from(text.trim()).length, 1, 1000);
    return isText && typeof fieldIn(put, 'onlyMe') === 'boolean';
  },
  writeOn: put => typeof put === 'string' && !Number.isNaN(Date.parse(put)),
  quiz: put => {
    const possible = fieldIn(put, 'possible');
    return (
      typeof possible === 'number' &&
      possible <= 10_000 &&
      isBetween(fieldIn(put, 'earned'), 0, possible) &&
      typeof fieldIn(put, 'try') === 'string' &&
      typeof fieldIn(put, 'questions') === 'object'
    );
  },
  wrote: put => typeof put === 'object',
  revision: put => {
    const fix = fieldIn(put, 'whatToFix');
    return typeof fix === 'string' && Array.from(fix).length <= 2000 && typeof fieldIn(put, 'isDone') === 'boolean';
  },
};
