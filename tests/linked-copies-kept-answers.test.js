/**
 * A change to work that is in another class too, made there as well (data-api/linkedCopies.ts, linkedParts.ts): only what
 * the copy still had the same is changed, categories, rubrics, units and competencies go by name, the copy's own changes
 * stay, and its students' grades follow, in all three grading styles. The answers are the old computer app's, recorded
 * before it was deleted (Dec 29, 2026): fixtures/old-answers/linked-copies.json.
 *
 * The old app had no Undo here. It is Colin's (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 5): it
 * puts every grade back as it was, and leaves the rest of the change.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { forgetKept, openKept, signedIn } from './helpers/kept-assessment-class.js';
import { readGrade } from '../data-api/grades.ts';
import { makeLinkedChanges, readLinkedChanges } from '../data-api/linkedCopies.ts';

const kept = JSON.parse(readFileSync(new URL('./fixtures/old-answers/linked-copies.json', import.meta.url), 'utf8'));
const [HERE, THERE] = [kept.here.id, kept.there.id];

/** What the old app called two of the parts. Max Points is part of the scoring now. */
const PARTS_NOW = { 'proficiency weight': 'Factor', 'max points': 'scoring' };

/** Work put on a rubric takes its marks from its competencies to the rubric's rows, and Undo leaves them there. The old app
    has no answer to hold it to: reported on Dec 29, 2026, and not held here. */
const UNDO_NOT_HELD = 'onto a rubric both have';

/** One piece of the parts given, the last first. A null is none. */
const pieceOf = (...parts) =>
  Object.fromEntries(Object.entries(Object.assign({}, ...parts)).filter(([, value]) => value !== null));

const copyNow = () => getAssessments(THERE).find(({ id }) => id === kept.copy.id);
const gradesThere = () => kept.there.held.students.map(({ id }) => readGrade(THERE, id).text);

/** As the old app stored it. A Factor of 1, or a factored score not shown, may be stored or left out: it is the same. */
const asStored = ({ weight = 1, studentsSeeFactored = false, ...piece }) => ({ ...piece, weight, studentsSeeFactored });

let session;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] });
  localStorage.clear();
  session = signedIn();
  session.server.on('list_assessment_copies', () => ({
    data: [
      { course_id: HERE, assessment_id: kept.lab.id },
      { course_id: THERE, assessment_id: kept.copy.id },
    ],
    error: null,
  }));
});
afterEach(() => {
  setActiveTerm(THERE, null);
  forgetKept(HERE);
  forgetKept(THERE);
  session.signOut();
  vi.useRealTimers();
});

/** Both classes open, with the change already saved in the first. */
function openBoth(style, { was, now, own, marks }) {
  const [before, after] = [pieceOf(kept.lab, was), pieceOf(kept.lab, was, now)];
  const row = ({ id, name, gradeLevel }) => ({ id, name, gradeLevel, gradingSystem: style });
  openKept(row(kept.here), { ...kept.here.held, assessments: [after] });
  const assessments = [...kept.there.held.assessments, pieceOf(kept.copy, own)];
  openKept(row(kept.there), { ...kept.there.held, assessments, scores: kept.scores[marks] });
  setActiveTerm(THERE, 1);
  return [before, after];
}

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(kept.cases))('carries %s', async (name, old) => {
    const [before, after] = openBoth(style, old);
    expect(gradesThere()).toEqual(old.grades.before[style]);
    const changes = await readLinkedChanges(HERE, before, after);
    expect(changes).toHaveLength(old.changed ? 1 : 0);
    for (const { keeps } of changes) expect(keeps).toEqual(old.keeps.map(part => PARTS_NOW[part] ?? part));

    const undo = makeLinkedChanges(
      HERE,
      before,
      after,
      changes.map(({ copy }) => copy),
    );
    await settle();
    expect(asStored(copyNow())).toEqual(asStored(old.stored));
    expect(session.sent()).toEqual(old.sent);
    expect(gradesThere()).toEqual(old.grades.after[style]);

    if (name === UNDO_NOT_HELD) return;
    if (gradesThere().join() !== old.grades.before[style].join()) expect(undo).not.toBeNull();
    undo?.();
    expect(gradesThere()).toEqual(old.grades.before[style]);
    expect(copyNow().title).toBe(old.stored.title);
  });
});
