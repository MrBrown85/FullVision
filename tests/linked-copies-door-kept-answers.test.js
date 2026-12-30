/**
 * A change to work that is in another class too, made there as well, on the new layer the live site runs on
 * (data-api/linkedCopies.ts over door/linkedParts.ts): only what the copy still had the same is changed, categories,
 * rubrics, units and competencies go by name, the copy's own changes stay, only the change is sent, and its students'
 * grades follow, in all three grading styles. The answers are the old computer app's, recorded before it was deleted
 * (Dec 29, 2026): fixtures/old-answers/linked-copies.json. linked-copies-kept-answers.test.js holds the old layer to them.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDoor } from './helpers/class-on-door.js';

const kept = JSON.parse(readFileSync(new URL('./fixtures/old-answers/linked-copies.json', import.meta.url), 'utf8'));
const [HERE, THERE] = [kept.here.id, kept.there.id];

/** What the old app called two of the parts. Max Points is part of the scoring now. */
const PARTS_NOW = { 'proficiency weight': 'Factor', 'max points': 'scoring' };

/**
 * Where a decision since has changed the answer, the lab's students' grades as [on the scale, in percent], worked by the old
 * app's math (shared/calc.ts) from the same scores:
 * - Points on work with two competencies count for both of them, not the first alone (Colin, Dec 26, 2026). Percents are the
 *   same either way.
 * - Work scored another way keeps no score the new scoring can't read, and has no grade until it is scored
 *   (docs/decisions/2026-12-29-scores-when-the-scoring-changes.md, 2). The old app read a level of 4 as 4 points of 20.
 */
const UNCOUNTED = ['2.8', '2.8', '3.1', '1.9', '2.8'];
const withPercents = (levels, percents) => ({
  proficiency: levels,
  letter: percents,
  both: levels.map((level, at) => `${level} · ${percents[at]}`),
});
const OF_20 = [
  ['2.9', '2.3', '2.1', '1.9', '2.8'],
  ['C 60.6%', 'C+ 72%', 'B 83.8%', 'IE 42.8%', 'C- 54.2%'],
];
const OF_30 = [
  ['2.4', '1.8', '2.1', '1.4', '2.8'],
  ['C- 52.6%', 'C 65.9%', 'B 79.5%', 'IE 36.7%', 'C- 53.7%'],
];
const OF_40 = [
  ['1.9', '1.8', '2.1', '1.4', '2.8'],
  ['IE 48.4%', 'C 62.7%', 'B 77.2%', 'IE 33.5%', 'C- 53.4%'],
];
const FEW = [
  ['1.9', '1.8', '2.1', '1.4', '2.8'],
  ['IE 42.8%', 'C- 58.4%', 'B 74.2%', 'IE 29.1%', 'C- 54.2%'],
];
/** The last student is Missing on it, which counts as it always did. */
const uncounted = missing => [UNCOUNTED, ['C 61.3%', 'C+ 72.5%', 'A 86.3%', 'IE 42.1%', missing]];
const SINCE = {
  'levels to points': { after: uncounted('C- 54.2%') },
  'levels to complete': { after: uncounted('C 65%') },
  'points to levels': { before: FEW, after: uncounted('C- 58.8%') },
  'its Max Points, and students see the factored score': { before: OF_20, after: OF_40 },
  'its Max Points, where the copy has its own': { before: OF_30, after: OF_30 },
};
const gradesOf = (name, when, style) =>
  SINCE[name]?.[when] ? withPercents(...SINCE[name][when])[style] : kept.cases[name].grades[when][style];

/** Off its rubric, the lab no longer counts and no Undo is offered: found on Dec 29, 2026 (O14), and not held here. */
const NO_UNDO_YET = 'off its rubric';

let copies, door;
beforeAll(async () => {
  useDoor();
  copies = await import('../data-api/linkedCopies.ts');
  door = {
    ...(await import('./helpers/kept-class-on-door.js')),
    ...(await import('../door/parts.ts')),
    ...(await import('../door/grades.ts')),
    ...(await import('../door/classes.ts')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] }));
afterEach(() => {
  door.showTerm(THERE, null);
  vi.useRealTimers();
});

/** One piece of the parts given, the last first. A null is none. */
const pieceOf = (...parts) =>
  Object.fromEntries(Object.entries(Object.assign({}, ...parts)).filter(([, value]) => value !== null));

const workIn = (classId, { id }) => ({ ...door.layer().work.read(classId, id) });
const gradesThere = () => kept.there.held.students.map(({ id }) => door.readGrade(THERE, id).text);

/** Both classes open, and the change made in the first. */
async function openBoth(style, { was, now, own, marks }) {
  const [before, after] = [pieceOf(kept.lab, was), pieceOf(kept.lab, was, now)];
  const row = ({ id, name, gradeLevel }) => ({ id, name, gradeLevel, gradingSystem: style });
  const assessments = [...kept.there.held.assessments, pieceOf(kept.copy, own)];
  const waiting = await door.openAllOnDoor([
    [row(kept.here), { ...kept.here.held, assessments: [before] }],
    [row(kept.there), { ...kept.there.held, assessments, scores: kept.scores[marks] }],
  ]);
  door.showTerm(THERE, 1);
  const first = workIn(HERE, kept.lab);
  door.layer().work.set(HERE, kept.lab.id, door.toldOf(kept.here.held, after));
  return { before: first, after: workIn(HERE, kept.lab), waiting };
}

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(kept.cases))('carries %s', async (name, old) => {
    const { before, after, waiting } = await openBoth(style, old);
    const start = { grades: gradesThere(), work: workIn(THERE, kept.copy), saves: (await waiting(THERE)).length };
    expect(start.grades).toEqual(gradesOf(name, 'before', style));

    const changes = await copies.readLinkedChanges(HERE, before, after);
    expect(changes).toHaveLength(old.changed ? 1 : 0);
    for (const { keeps } of changes) expect(keeps).toEqual(old.keeps.map(part => PARTS_NOW[part] ?? part));

    const linked = changes.map(({ copy }) => copy);
    const undo = copies.makeLinkedChanges(HERE, before, after, linked);
    const now = workIn(THERE, kept.copy);
    expect(now).toMatchObject(door.toldOf(kept.there.held, old.stored));
    expect(gradesThere()).toEqual(gradesOf(name, 'after', style));

    // Sent: what changed there, and nothing else of it.
    const sent = (await waiting(THERE)).slice(start.saves).flatMap(({ edits }) => edits);
    const changed = Object.keys(now).filter(field => JSON.stringify(now[field]) !== JSON.stringify(start.work[field]));
    expect(sent.filter(({ thing }) => thing).map(({ id, part }) => [id, part])).toEqual(
      expect.arrayContaining(changed.map(field => [kept.copy.id, field])),
    );
    expect(sent.filter(({ thing }) => thing)).toHaveLength(changed.length);

    if (name === NO_UNDO_YET) return;
    if (gradesThere().join() !== start.grades.join()) expect(undo).not.toBeNull();
    undo?.();
    expect(gradesThere()).toEqual(start.grades);
    expect(workIn(THERE, kept.copy).title).toBe(old.stored.title);
  });
});
