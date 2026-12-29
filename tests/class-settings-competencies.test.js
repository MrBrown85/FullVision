/**
 * Class Settings' Competencies: what a change asks names each grade it then moves, on classes fast-check makes up; what is
 * taken out keeps its scores; and Re-link reviews real courses of the BC bank (data-api/mapChanges.ts, curriculum.ts).
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readClassMap, readRemoved } from '../data-api/classMap.ts';
import { loadCurriculum } from '../data-api/curriculum.ts';
import { readLevelWords, saveLevelWords } from '../data-api/levelWords.ts';
import { isSubjectEmpty, movesOfMap, newFolderId, saveMap } from '../data-api/mapChanges.ts';
import { competenciesIn, competencyFile } from '../features/class-settings/model/competencyFile.ts';
import {
  changesOf,
  pickChanged,
  pickReplaced,
  reviewCourses,
  reviewFile,
  tickAdd,
} from '../features/class-settings/model/relink.ts';
import { canApply, reviewSaid } from '../features/class-settings/model/relinkWords.ts';
import { askThenSave, madeUpClass, seedClass } from './helpers/class-with-grades.js';

const RUNS = Number(process.env.FC_RUNS) || 80;
const LONG = { timeout: 60000 + RUNS * 200 };
const signedIn = window.isDemoMode;
beforeEach(() => (window.isDemoMode = () => true)); // no server, and nothing waits for one
afterEach(() => (window.isDemoMode = signedIn));

const id = fc.constantFrom('secT1', 'secT2', 'secT3');
const change = fc.oneof(
  fc.record({
    kind: fc.constant('place'),
    ids: fc.uniqueArray(id, { minLength: 1 }),
    folder: fc.constantFrom('g1', null),
    before: fc.option(id),
  }),
  fc.record({ kind: fc.constant('remove'), ids: fc.uniqueArray(id, { minLength: 1, maxLength: 2 }) }),
  fc.record({ kind: fc.constant('edit'), id, to: fc.record({ subject: fc.constantFrom('SCI', 'SOC') }) }),
  fc.record({ kind: fc.constant('folder'), id: fc.constant('g1'), to: fc.record({ isOne: fc.boolean() }) }),
  fc.constantFrom({ kind: 'drop folder', id: 'g1' }, { kind: 'folders', areOne: true, only: 'g1' }),
  fc.constant({ kind: 'folders', areOne: false, only: null }),
);

it(`names each grade a change then moves, on ${RUNS} made-up classes (Y7, Y9, Y12, Z14, AA2)`, LONG, async () => {
  let moved = 0;
  const same = fc.asyncProperty(
    madeUpClass,
    fc.array(change, { minLength: 1, maxLength: 3 }),
    async (made, changes) => {
      const { moves } = await askThenSave(
        made,
        cid => movesOfMap(cid, changes),
        cid => saveMap(cid, changes),
      );
      moved += moves.length ? 1 : 0;
    },
  );
  await fc.assert(same, { numRuns: RUNS });
  expect(moved).toBeGreaterThan(0);
});

const [plain] = await fc.sample(madeUpClass, { numRuns: 1, seed: 3 });
const order = cid => readClassMap(cid).competencies.map(each => each.id);

it('keeps the teacher’s order, and puts one back in its place with its scores (AA4, decision 8)', () => {
  seedClass('order', { ...plain, folder: 'none' });
  const [first, second, ...rest] = order('order');
  saveMap('order', [{ kind: 'place', ids: [second], folder: null, before: first }]);
  expect(order('order')).toEqual([second, first, ...rest]);
  expect(getLearningMap('order').sections.map(section => section.displayOrder)).toEqual(
    order('order').map((_, at) => at),
  );
  const scores = JSON.stringify(getScores('order'));
  saveMap('order', [{ kind: 'remove', ids: [second] }]);
  expect(readRemoved('order').map(each => each.id)).toEqual([second]);
  expect(isSubjectEmpty('order', 'SCI')).toBe(false);
  saveMap('order', [{ kind: 'put back', ids: [second] }]);
  expect(order('order')).toEqual([second, first, ...rest]);
  expect(JSON.stringify(getScores('order'))).toBe(scores);
});

it('makes a folder of two, and the teacher’s level words follow a new name (Y8, Z10, Z11)', () => {
  seedClass('words', { ...plain, folder: 'none' });
  const [first, second] = order('words');
  const folder = newFolderId();
  saveMap('words', [{ kind: 'add folder', id: folder, name: 'Labs', colour: '', ids: [first, second] }]);
  expect(readClassMap('words').competencies.filter(each => each.folder === folder)).toHaveLength(2);
  saveLevelWords('words', first, [{ level: 2, words: 'Nearly there.' }]);
  saveMap('words', [{ kind: 'edit', id: first, to: { name: 'Safety', iCan: ['I can be safe'] } }]);
  expect(readLevelWords('words', first)[1].words).toBe('Nearly there.');
  saveLevelWords('words', first, [{ level: 2, words: '' }]);
  expect(readLevelWords('words', first)[1].words).toBe(readLevelWords('words', first)[1].without);
});

describe('Re-link', () => {
  const read = name => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
  beforeEach(async () => {
    vi.stubGlobal('fetch', async path => ({ ok: true, json: async () => read(String(path).replace(/^\//, '')) }));
    await loadCurriculum();
  });
  afterEach(() => vi.unstubAllGlobals());
  const fill = (cid, courses) => {
    seedClass(cid, { ...plain, size: 0 });
    _cache.learningMaps[cid] = buildLearningMapFromTags(courses);
    COURSES[cid].curriculumTags = courses;
  };

  it('finds nothing to do in a class made from today’s bank, then what the teacher changed (AA13-AA16, AA18)', () => {
    fill('sci', ['SCI8']);
    const all = readClassMap('sci').competencies;
    expect(reviewCourses('sci', ['SCI8'])).toMatchObject({
      add: [],
      changed: [],
      replaced: [],
      filled: [],
      onlyMine: [],
    });
    saveMap('sci', [
      { kind: 'edit', id: all[0].id, to: { words: 'My own words' } },
      { kind: 'edit', id: all[1].id, to: { iCan: [] } },
      { kind: 'remove', ids: [all[2].id] },
      { kind: 'edit', id: all[3].id, to: { bankId: '', source: '', code: 'ZZ', name: 'Mine', words: 'Mine' } },
    ]);
    const review = reviewCourses('sci', ['SCI8']);
    expect(review.changed.map(({ mine }) => mine.id)).toEqual([all[0].id]);
    expect(review.filled.map(({ mine }) => mine.id)).toEqual([all[1].id]);
    expect(review.onlyMine.map(({ mine }) => mine.id)).toEqual([all[3].id]);
    // The one removed comes back; the one that became the teacher's own is offered again, unticked.
    expect(review.add.map(({ removed, isOn }) => [removed?.id ?? null, isOn])).toEqual([
      [all[2].id, true],
      [null, false],
    ]);
    expect(reviewSaid(review)).toBe(
      `2 changes: add back ${all[2].name}; add I Can statements to ${all[1].name}. Scores are kept.`,
    );
    saveMap('sci', changesOf(pickChanged(tickAdd(review, review.add[1]), review.changed[0], true)));
    const after = reviewCourses('sci', ['SCI8']);
    expect([after.changed, after.filled, after.add]).toEqual([[], [], []]);
    expect(order('sci').slice(0, 3)).toEqual(all.slice(0, 3).map(each => each.id));
    expect(order('sci')).toHaveLength(all.length + 1);
  });

  it('a course linked later is a subject of its own, and a new link alone can be applied (AA22, AA24)', () => {
    fill('later', ['SCI8']);
    const mine = readClassMap('later').competencies.length;
    let review = reviewCourses('later', ['SCI8', 'ELA8']);
    expect(review.add.length).toBeGreaterThan(0);
    // A class built from today's bank starts with them unticked.
    for (const { incoming } of review.add)
      review = tickAdd(
        review,
        review.add.find(each => each.incoming === incoming),
      );
    saveMap('later', changesOf(review));
    const now = readClassMap('later');
    expect(now.courses).toEqual(['SCI8', 'ELA8']);
    expect(now.subjects.filter(({ isGone }) => !isGone)).toHaveLength(2);
    const [, own] = now.subjects;
    expect(now.competencies.slice(mine).every(({ subject }) => subject === own.id)).toBe(true);
    expect(now.competencies.slice(0, mine).some(({ subject }) => subject === own.id)).toBe(false);

    const same = reviewCourses('later', ['SCI8', 'ELA8']);
    expect([reviewSaid(same), canApply(same)]).toEqual(['No changes.', false]);
    saveMap('later', [{ kind: 'courses', courses: ['SCI8'] }]);
    const link = reviewCourses('later', ['SCI8', 'ELA8']);
    expect(link.add).toEqual([]);
    expect([reviewSaid(link), canApply(link)]).toEqual([
      'No competency changes. Apply saves the new curriculum link.',
      true,
    ]);
    saveMap('later', changesOf(link));
    expect(readClassMap('later').courses).toEqual(['SCI8', 'ELA8']);
  });

  it('pairs an older class with what the Ministry has now, one for several (AA17)', () => {
    const [old] = read('curriculum_crosswalk.json').pairs.DANCE10;
    fill('dance', ['DANCE10']);
    _cache.learningMaps.dance = {
      _customized: true,
      _flatVersion: 2,
      subjects: [{ id: 'DANCE10', name: 'Dance 10', color: '' }],
      competencyGroups: [],
      sections: [
        {
          id: 'old1',
          subject: 'DANCE10',
          name: 'Moving',
          tags: [{ id: 'old1', code: old.code, label: 'Moving', text: old.raw, source_text: old.raw }],
        },
      ],
    };
    const review = reviewCourses('dance', ['DANCE10']);
    expect(review.replaced).toHaveLength(1);
    expect(review.replaced[0].incoming.map(({ bankId }) => bankId)).toEqual(old.to);
    expect(review.add.every(({ isOn }) => isOn)).toBe(true);
    const taken = { ...pickReplaced(review, review.replaced[0], true), add: [] };
    saveMap('dance', changesOf(taken));
    const { competencies, folders } = readClassMap('dance');
    expect(competencies).toHaveLength(1 + old.to.length);
    expect(competencies[0]).toMatchObject({ id: 'old1', name: 'Moving' });
    expect(folders.map(({ id }) => id)).toContain(competencies[0].folder);

    // Under its own name, a new name goes everywhere it is named. Under a wider heading, the heading stays.
    const names = () => {
      const [section] = _cache.learningMaps.dance.sections;
      return [section.name, section.shortName, section.tags[0].label];
    };
    const rename = name => saveMap('dance', [{ kind: 'edit', id: 'old1', to: { name } }]);
    rename('Moving With Others (Pairs)');
    expect(names()).toEqual(['Moving With Others (Pairs)', 'Moving With Others', 'Moving With Others (Pairs)']);
    _cache.learningMaps.dance.sections[0].name = 'Moving';
    rename('Pair Work');
    expect(names()).toEqual(['Moving', 'Moving With Others', 'Pair Work']);
  });

  it('a file saved from a class matches it when it is read back (AA7, AA8, AA25)', () => {
    fill('file', ['ELA8', 'SS8']);
    const { text } = competencyFile('Humanities 8', readClassMap('file'));
    const review = reviewFile('file', 'mine.csv', competenciesIn(text));
    expect(review.same).toHaveLength(readClassMap('file').competencies.length);
    expect(changesOf(review)).toEqual([]);
  });
});
