/**
 * A printed rubric or score sheet (data-api/rubricSheets.ts, rubricPrints.ts) against today's (teacher/rubric-print.ts) on
 * made-up classes: each student's name, levels, + and −, comments, ticks, mark and status, and never a draft. The
 * fingerprint must be the same letter for letter: it says on every device, in both apps, whether a sheet has changed since
 * it was printed. FC_RUNS sets how many classes. It goes when the old page does.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { markPrinted, readPrints } from '../data-api/rubricPrints.ts';
import { readSheets } from '../data-api/rubricSheets.ts';
import { ReportScores } from '../shared/report-scores.ts';
import { RubricPrint } from '../teacher/rubric-print.ts';
import { makeClass } from './helpers/report-card-classes.js';

const RUNS = Number(process.env.FC_RUNS) || 60;

beforeAll(() => vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] }));
afterAll(() => {
  vi.useRealTimers();
  localStorage.clear();
});

const handout = read => ReportScores.withReportScores('handout', read);
const LEVELS = { 1: 'Emerging', 2: 'Developing', 3: 'Proficient', 4: 'Extending' };

const today = (cid, aid, sid) => {
  const sheet = handout(() => RubricPrint.sheetData(cid, aid, sid, 'preferred'));
  if (!sheet) return null;
  const isOwn = window.RubricScale.has(sheet.rubric);
  return {
    student: sheet.studentName,
    status: sheet.status,
    feedback: sheet.feedback,
    isScored: sheet.scored,
    mark: sheet.overall && { text: sheet.overall.text, word: sheet.overall.word },
    rows: sheet.rows.map(({ criterion, level, mod, comment, beyond, codes }) => {
      const sign = mod > 0 ? '+' : mod < 0 ? '−' : '';
      const given = isOwn
        ? level && window.RubricScale.label(sheet.rubric, window.RubricScale.fromStored(sheet.rubric, level, mod))
        : level && [LEVELS[level], sign].filter(Boolean).join(' ');
      return { id: criterion.id, given: given || '', comment: comment || '', beyond: beyond || '', codes };
    }),
  };
};
const mine = ({ student, status, feedback, isScored, mark, rows }) => ({
  student,
  status,
  feedback,
  isScored,
  mark,
  rows: rows.map(({ id, given, comment, beyond, codes }) => ({ id, given, comment, beyond, codes })),
});

/** The made-up class, with what is written on work: a comment on each row, one on the piece, and some with a scale of
 * their own. */
function writtenClass(seed) {
  const cid = makeClass(seed, { hasQuiz: false });
  for (const entries of Object.values(getScores(cid)))
    entries.forEach((entry, at) => {
      if (at % 2)
        Object.assign(entry, { critNote: `Row ${at}`, critBeyond: at % 3 ? '' : 'More', note: 'One\n\n Two' });
    });
  const own = [1, 2, 3, 4, 5].map(k => ({ k, name: `Step ${k}`, level: Math.min(k, 4), mod: k === 5 ? 1 : 0 }));
  if (seed % 3 === 0) _cache.rubrics[cid] = _cache.rubrics[cid].map(rubric => ({ ...rubric, scale: own }));
  if (seed % 3 === 1) _cache.rubrics[cid] = _cache.rubrics[cid].map(rubric => ({ ...rubric, style: 'single_point' }));
  return cid;
}

const reached = { sheets: 0, rubrics: 0, hidden: 0 };

it('says what today’s sheet says, shows no draft, and marks a print as today’s app would', () => {
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const cid = writtenClass(seed);
    const ids = getStudents(cid).map(({ id }) => id);
    for (const { id: aid } of getAssessments(cid).filter(each => !isDibelsScored(each))) {
      const sheets = readSheets(cid, aid, ids, 'preferred');
      expect(sheets).toHaveLength(ids.length);
      for (const sheet of sheets) {
        expect(mine(sheet), `class ${seed}, ${aid}, ${sheet.key}`).toEqual(today(cid, aid, sheet.key));
        const isMarked = getScores(cid)[sheet.key]?.some(entry => entry.assessmentId === aid && entry.score);
        reached.sheets += 1;
        reached.rubrics += sheet.rubric ? 1 : 0;
        reached.hidden += isMarked && !sheet.isScored ? 1 : 0;
      }
      markPrinted(cid, aid, ids);
      for (const { id, stands } of readPrints(cid, aid)) {
        const { kind } = handout(() => RubricPrint.printState(cid, aid, id));
        expect(stands, `class ${seed}, ${aid}, ${id}`).toBe(kind);
      }
    }
  }
  expect(reached.sheets).toBeGreaterThan(200);
  expect(reached.rubrics).toBeGreaterThan(50);
  expect(reached.hidden, 'a draft that is left out').toBeGreaterThan(5);
}, 60_000);
