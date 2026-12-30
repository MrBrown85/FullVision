/**
 * The made-up classes in tests/fixtures/old-answers/reported-classes*.json, put where shared/ keeps a class once it has
 * loaded. A mark there is [piece, row, score, + or −, what else is written on it].
 */
import { noteChoice } from '../../data-api/changes.ts';

/** Work with no date counts from the day it was marked. */
export const DAY_MARKED = '2026-10-01';

const entryOf =
  work =>
  ([assessmentId, tagId, score, mod, more]) => ({
    ...{ assessmentId, tagId, score, mod, type: 'summative', note: '', ...more },
    date: work.find(({ id }) => id === assessmentId).date || DAY_MARKED,
  });

/** Work was made in the order it is listed. */
export const madeAt = position => `2026-09-01T00:00:${String(position).padStart(2, '0')}.000Z`;

/** Puts the class in, and gives its id. `rubrics`: the ones the classes share, by id. */
export function openReported(kept, rubrics) {
  const { id, course, map, students, work, marks } = structuredClone(kept);
  COURSES[id] = { id, ...course };
  const parts = {
    ...{ courseConfigs: kept.config, categories: kept.categories, statuses: kept.statuses },
    ...{ gradeReturns: kept.drafts, overrides: kept.byHand, termRatings: kept.basis, rubricChecks: kept.ticks },
    ...{ dibels: kept.readings, rubrics: kept.rubrics.map(rubric => rubrics[rubric]) },
  };
  for (const [part, held] of Object.entries(parts)) _cache[part][id] = structuredClone(held);
  _cache.learningMaps[id] = { ...map, _customized: true, _version: 1 };
  _cache.students[id] = students;
  _cache.assessments[id] = work.map((piece, at) => ({ ...piece, type: 'summative', created_at: madeAt(at) }));
  _cache.scores[id] = Object.fromEntries(
    Object.entries(marks).map(([student, all]) => [student, all.map(entryOf(work))]),
  );
  clearProfCache();
  noteChoice(); // what the pages had read is out of date
  return id;
}
