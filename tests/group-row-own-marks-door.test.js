/**
 * A grade: one member's own mark on a row of group work, on a Six-Point and a Single-Point rubric. What is pressed on a
 * member's line is theirs alone, on the group's line it is everyone's still with the group there, and nobody's own mark is
 * written over by the group's. As the Grader and an Assignments card press it, on the new layer the live site runs on. The
 * old computer app's rules (tests/assign-group-lines.test.js, e2e/grader-group-rows.spec.js), until Dec 29, 2026.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [CLASS, WORK] = ['group-class', 'essay'];
let app, pages;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../data-api/blocks.ts')),
    ...(await import('../data-api/fills.ts')),
    ...(await import('../data-api/grades.ts')),
    ...(await import('../data-api/groupRows.ts')),
    ...(await import('../data-api/marking.ts')),
    ...(await import('../data-api/marks.ts')),
  };
  pages = {
    'the Grader': await import('../features/grader/model/act.ts'),
    'an Assignments card': await import('../features/assignments/model/act.ts'),
  };
});

/** The BC Ministry's six, with what each counts as (docs/DECISIONS.md, "Rubric Levels"). */
const SIX = [
  [1, 'Unacceptable', 1, 0],
  [2, 'Inadequate', 1, 1],
  [3, 'Barely Adequate', 2, 0],
  [4, 'Competent', 3, 0],
  [5, 'Proficient', 3, 1],
  [6, 'Superior', 4, 0],
].map(([k, name, level, sign]) => ({ k, name, level, sign }));

const GROUP = ['ana', 'ben', 'cam'];
let parts;
/** An essay by a group of three. Thesis is graded for each of them, and Voice for the group. */
async function open(rubric) {
  parts = await openOnDoor({
    id: CLASS,
    fields: { name: 'English 10', grade: '10', gradingStyle: 'proficiency', method: 'average' },
    things: [
      ['competency', 'argue', { name: 'Argue' }],
      ['competency', 'write', { name: 'Write' }],
      ['rubric', 'guide', { name: 'Essay Guide', ...rubric }],
      [
        'criterion',
        'thesis',
        { rubric: 'guide', name: 'Thesis', competencies: ['argue'], words: { 3: 'A clear claim' } },
      ],
      [
        'criterion',
        'voice',
        { rubric: 'guide', name: 'Voice', competencies: ['write'], words: { 3: 'A clear voice' } },
      ],
      ['checkbox', 'claims', { criterion: 'thesis', level: 3, label: 'Makes a claim' }],
      ...studentNamed('ana', 'Ana', 'Abel'),
      ...studentNamed('ben', 'Ben', 'Byrne'),
      ...studentNamed('cam', 'Cam', 'Cole'),
      [
        'assessment',
        WORK,
        {
          ...{ title: 'Essay', assigned: '2026-10-05', scoring: 'levels', rubric: 'guide' },
          ...{ way: 'group', groups: [GROUP], groupWork: 'group', eachStudent: ['thesis'] },
        },
      ],
    ],
  });
}
const cell = studentId => ({ classId: CLASS, studentId, assessmentId: WORK });

/** What each of the group has on a row: "3+", or '' for none. */
const levelsOn = row =>
  GROUP.map(id => {
    const { level, plusMinus } = app.readMark(cell(id)).levels[row] ?? {};
    return level ? `${level}${plusMinus > 0 ? '+' : plusMinus < 0 ? '−' : ''}` : '';
  });
const wordsOn = (row, which) => GROUP.map(id => app.readMarked(CLASS, id, WORK).comments[row][which]);
/** Who a mark is on its way for. */
const sentFor = async () => [
  ...new Set((await parts.waiting(CLASS)).flatMap(({ edits }) => edits.flatMap(({ student }) => student ?? []))),
];
const linesOn = row => {
  const [block] = app.readBlocks(CLASS, WORK);
  const { group, own } = app.readRowLines(CLASS, WORK, block, row);
  return { group, own };
};

describe.each(['the Grader', 'an Assignments card'])('a Six-Point rubric in %s', page => {
  const press = (student, row, key) => expect(pages[page].levelPicked(cell(student), row, key)).toBeNull();

  it.each(SIX.map(({ k, name, level, sign }) => [`${k} ${name}`, k, `${level}${sign ? '+' : ''}`]))(
    '%s on a member’s line is theirs alone, and reads back as it was pressed',
    async (_, key, stored) => {
      await open({ levels: SIX });
      expect(linesOn('thesis')).toEqual({ group: null, own: GROUP });
      press('ben', 'thesis', key);
      expect(levelsOn('thesis')).toEqual(['', stored, '']);
      expect(app.readMarked(CLASS, 'ben', WORK).keys).toEqual({ thesis: key });
      expect(await sentFor()).toEqual(['ben']);
    },
  );

  it('on the group’s line it is everyone’s, but not that of a member apart on the row', async () => {
    await open({ levels: SIX });
    press('ana', 'voice', 5);
    expect(levelsOn('voice')).toEqual(['3+', '3+', '3+']);
    expect(app.gradeRowSeparately(cell('ben'), 'voice')).toBe(true);
    expect(linesOn('voice')).toEqual({ group: 'ana', own: ['ben'] });
    press('ben', 'voice', 2);
    expect(levelsOn('voice')).toEqual(['3+', '1+', '3+']);
    press('ana', 'voice', 6);
    expect(levelsOn('voice')).toEqual(['4', '1+', '4']);
  });

  // Ben: a 6 (4) and a 5 (3+), 3.67 on average. Ana and Cam: a 3 (2) and a 5 (3+), 2.67.
  it('each one’s grade is of their own marks', async () => {
    await open({ levels: SIX });
    press('ana', 'voice', 5);
    press('ana', 'thesis', 3);
    press('ben', 'thesis', 6);
    press('cam', 'thesis', 3);
    expect(GROUP.map(id => app.readGrade(CLASS, id).text)).toEqual(['2.7', '3.7', '2.7']);
  });
});

describe('a Single-Point rubric', () => {
  const write = (student, row, which, words) =>
    expect(app.giveRowComment(cell(student), row, which, words)).toEqual({ saved: true });

  it('Work On and Went Beyond on a member’s line are theirs alone', async () => {
    await open({ style: 'single_point' });
    write('ben', 'thesis', 'comment', 'Say it sooner.');
    write('ben', 'thesis', 'wentBeyond', 'A second claim.');
    expect(wordsOn('thesis', 'comment')).toEqual(['', 'Say it sooner.', '']);
    expect(wordsOn('thesis', 'wentBeyond')).toEqual(['', 'A second claim.', '']);
    expect(await sentFor()).toEqual(['ben']);
  });

  it('on the group’s line they are everyone’s, but not those of a member apart on the row', async () => {
    await open({ style: 'single_point' });
    write('ana', 'voice', 'comment', 'Shorter sentences.');
    write('ana', 'voice', 'wentBeyond', 'Reads aloud well.');
    expect(wordsOn('voice', 'comment')).toEqual(Array(3).fill('Shorter sentences.'));
    expect(wordsOn('voice', 'wentBeyond')).toEqual(Array(3).fill('Reads aloud well.'));
    app.gradeRowSeparately(cell('cam'), 'voice');
    write('cam', 'voice', 'comment', 'Yours is steady.');
    write('ana', 'voice', 'comment', 'Vary them.');
    expect(wordsOn('voice', 'comment')).toEqual(['Vary them.', 'Vary them.', 'Yours is steady.']);
  });
});

describe('the whole block at once', () => {
  const three = { level: 3, plusMinus: 0 };

  it('Fill Row sets every line: the group’s rows, and each member’s own', async () => {
    await open({});
    app.giveRowLevel(cell('ben'), 'thesis', { level: 1, plusMinus: 0 });
    const [block] = app.readBlocks(CLASS, WORK);
    app.fillBlock(CLASS, WORK, block, three);
    expect([levelsOn('thesis'), levelsOn('voice')]).toEqual([
      ['3', '3', '3'],
      ['3', '3', '3'],
    ]);
  });

  it('Set Everyone To fills each line with nothing on it, and leaves a member’s own mark', async () => {
    await open({});
    app.giveRowLevel(cell('ben'), 'thesis', { level: 1, plusMinus: 0 });
    app.setEveryone(CLASS, WORK, three);
    expect([levelsOn('thesis'), levelsOn('voice')]).toEqual([
      ['3', '1', '3'],
      ['3', '3', '3'],
    ]);
  });

  it('a box ticked on a member’s line is their tick, and moves their level alone', async () => {
    await open({ style: 'advanced' });
    app.typeTick(cell('cam'), 'thesis', 'claims', true);
    expect(GROUP.map(id => app.readMarked(CLASS, id, WORK).ticked)).toEqual([[], [], ['claims']]);
    expect(levelsOn('thesis')).toEqual(['', '', '3']);
  });
});
