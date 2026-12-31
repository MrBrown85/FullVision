/**
 * What Generate never puts in a comment to a family, pressed on Demo Mode's class: anything of a competency about a sensitive
 * topic (Colin, Nov 4 2026; K56 of the reporting plan), and a student's own answers or an observation (Oct 30 2026; I6). The
 * teacher may put either in.
 */
import { beforeAll, expect, it, vi } from 'vitest';
import sample from '../data-api/sampleClass.json';
import { sampleOf } from '../layer/demo/sample.ts';
import { startLive, useLive } from './helpers/live-start.js';

useLive();
const REPORT = 2;
let engineState, generate, readDesk, withoutWording;
beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(sample.made), toFake: ['Date'] });
  const engine = await import('../data-api/commentEngine.ts');
  engineState = engine.readEngineState;
  ({ generate } = await import('../features/reporting/model/act.ts'));
  ({ readDesk } = await import('../features/reporting/model/desk.ts'));
  const { BANK_SETS } = await import('../shared/bank-sets.js');
  window.BANK_SETS = null;
  await engine.loadCommentEngine();
  withoutWording = engineState();
  window.BANK_SETS = BANK_SETS;
  await engine.loadCommentEngine();
});

let made = 0;
/** The class with no comments written yet, its competencies the BC curriculum's that `bankId` answers with. */
async function open(bankId = (_position, own) => own) {
  const { things, marks } = structuredClone(sampleOf(sample));
  const id = `made-${(made += 1)}`;
  const kept = things.filter(({ thing }) => thing !== 'class' && thing !== 'report');
  kept
    .filter(({ thing }) => thing === 'competency')
    .forEach(({ fields }, position) => (fields.bankId = bankId(position, fields.bankId)));
  const { fields } = things.find(({ thing }) => thing === 'class');
  const { started } = await startLive([
    { id, fields, things: kept.map(({ thing, id: one, fields: put }) => [thing, one, put]), marks },
  ]);
  await started;
  return id;
}
/** What Generate writes for a few students, pressed several times for each. */
function pressed(classId) {
  return ['st1', 'st2', 'st3', 'st4'].flatMap(studentId =>
    Array.from({ length: 5 }, () => {
      const place = { classId, studentId, report: REPORT };
      generate(readDesk(place));
      const { rows, words, answers } = readDesk(place);
      expect(rows.length).toBeGreaterThan(3);
      return { rows, words, answers };
    }),
  );
}

// A competency of each topic, and words only a sentence about it would hold.
for (const [topic, bankId, words] of [
  ['safety', 'bc.phe10.cc.14', /unsafe|abus|exploit|warning sign/i],
  ['bullying', 'bc.phe10.cc.15', /bully|discriminat|stereotyp|targeted/i],
  ['substance use', 'bc.phe10.cc.19', /substance/i],
  ['identity', 'bc.phe10.cc.21', /identity|see themselves|present themselves/i],
  ['change in adolescence', 'bc.phe10.cc.20', /social changes|physical changes|adolescen|strategy that suits/i],
  ['mental well-being', 'bc.phe10.cc.18', /well-being|stress|why a strategy works/i],
])
  it(`never says ${topic}, though nearly every competency marked is about it`, async () => {
    const classId = await open((position, own) => (position % 9 ? bankId : own));
    const { ids, rows } = window.BANK_SETS;
    const ways = rows[ids[bankId]].slice(1, 6); // its name in a sentence, and its next steps
    for (const { words: said } of pressed(classId)) {
      expect(said).not.toMatch(words);
      expect(ways.filter(way => said.includes(way))).toEqual([]);
    }
  });

it('writes nothing at all until it knows which topics are sensitive', () => {
  expect([withoutWording, engineState()]).toEqual(['failed', 'here']);
});

it('never quotes a student’s answer or an observation', async () => {
  const classId = await open();
  const notes = sample.things.filter(({ thing }) => thing === 'observation').map(({ fields }) => fields.words);
  const firstOf = text => text.split('\n')[0].replace(/[.!?]$/, '');
  const all = pressed(classId);
  expect(all[0].answers.length).toBe(6);
  for (const { rows, words, answers } of all) {
    expect(rows.filter(row => row.words)).toEqual([]);
    for (const text of [...answers.map(each => each.text), ...notes]) expect(words).not.toContain(firstOf(text));
  }
});
