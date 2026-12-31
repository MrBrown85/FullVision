/**
 * The BC rules table: tests/bc-rules/cases.md, one grading case a row, each
 * answer worked out by hand from the Ministry's letter bands and the recorded
 * decisions. Every row is run twice: through layer/grades/, as a teacher's screen
 * on the live site has it (tests/helpers/bc-rules-layer.js), and through
 * shared/calc.ts's own functions, for as long as the old data layer needs it.
 *
 * tests/golden-grades.test.js pins grades to calc.js's own past output, so a
 * rule that was wrong stays pinned as right. This table doesn't come from
 * calc.js. When a row fails, the row is not changed to match: either calc.js
 * broke, or the row goes under "Known Disagreements" in the table (it is then
 * expected to fail) and to Colin, since a grade change needs his review.
 *
 * The bold cells are the answers. A row the reader here can't understand
 * fails with what it couldn't read, so a typing slip never passes silently.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeRow, levelOnScreen, levelWords, markName, openRow, overallOn } from './helpers/bc-rules-layer.js';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

const TABLE = readFileSync(new URL('./bc-rules/cases.md', import.meta.url), 'utf-8');
const CID = 'bc-rules';
const SID = 'stu';
const DEFAULT_DAY = 'Dec 15';
const TERMS = [
  { ordinal: 1, label: 'Report 1', starts_on: '2026-09-02', ends_on: '2026-11-27' },
  { ordinal: 2, label: 'Report 2', starts_on: '2026-11-30', ends_on: '2027-01-29' },
];
const METHODS = {
  Mean: 'average',
  'Most Recent Score': 'mostRecent',
  'Highest Score': 'highest',
  Median: 'median',
  Mode: 'mode',
  'Decaying Average': 'decayingAvg',
};

/* ── Reading the table ───────────────────────────────────────── */

const cellsOf = line =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(c => c.trim());

// Each "## N. Title" section's rows, as { column heading: cell }.
function readSections(text) {
  const sections = {};
  text.split(/^## /m).forEach(part => {
    const n = (part.match(/^(\d+)\. /) || [])[1];
    if (!n) return;
    const lines = part.split('\n').filter(l => l.trim().startsWith('|'));
    const heads = cellsOf(lines[0]);
    const rows = lines.slice(2).map(line => {
      const cells = cellsOf(line);
      if (cells.length !== heads.length) throw new Error('Row with the wrong number of cells: ' + line);
      return Object.fromEntries(heads.map((h, i) => [h, cells[i]]));
    });
    sections[n] = { title: part.split('\n')[0], rows };
  });
  return sections;
}

const SECTIONS = readSections(TABLE);
const KNOWN = [...TABLE.split('## Known Disagreements')[1].matchAll(/^- ([A-Z]\d+)\b/gm)].map(m => m[1]);

// An answer cell, "**A 86%**". "None yet" and "—" are nothing shown.
function answer(cell) {
  const m = cell.match(/^\*\*(.+)\*\*$/);
  if (!m) throw new Error('An answer is written in bold: ' + cell);
  return m[1] === 'None yet' ? '' : m[1];
}

const MONTHS = { Sep: '09', Oct: '10', Nov: '11', Dec: '12', Jan: '01', Feb: '02' };
// "Nov 27" in the 2026–27 school year.
function day(text) {
  const m = text.match(/^([A-Z][a-z]{2}) (\d{1,2})$/);
  if (!m || !MONTHS[m[1]]) throw new Error("Can't read the date: " + text);
  return (Number(MONTHS[m[1]]) < 9 ? '2027-' : '2026-') + MONTHS[m[1]] + '-' + m[2].padStart(2, '0');
}

// "3+" → { score: 3, mod: 1 }.
function level(text) {
  const m = text.match(/^([1-4])([+−]?)$/);
  if (!m) throw new Error("Can't read the mark: " + text);
  return { score: Number(m[1]), mod: m[2] === '+' ? 1 : m[2] ? -1 : 0 };
}

const STATUS = { Missing: 'NS', Excused: 'EXC' };

// "Quiz 8/10 (×4) (Oct 1) [Evidence]" → the assessment, its entries, its status.
function readPiece(text, i, categoryId) {
  const id = 'a' + i;
  const a = { id, title: text, date: '2026-10-' + String(i + 1).padStart(2, '0'), type: 'summative', categoryId };
  const out = { assessment: a, entries: [], status: null, competency: null, rubric: null };
  let rest = text.replace(/\s*\[(\w+)\]/, (_, name) => {
    out.competency = name;
    return '';
  });
  rest = rest.replace(/\s*\(([^)]+)\)/g, (_, note) => {
    if (note.startsWith('×')) a.weight = Number(note.slice(1));
    else a.date = note === 'no date' ? '' : day(note);
    return '';
  });
  const give = (tagId, mark) => {
    if (STATUS[mark]) out.status = STATUS[mark];
    else if (mark !== 'blank') out.entries.push({ assessmentId: id, tagId, date: a.date, ...level(mark) });
  };
  const rubric = rest.match(/^\w+ rubric (.+)$/);
  const points = rest.match(/^\w+ ([\d.]+|Missing|Excused|blank)\/(\d+)$/);
  const done = rest.match(/^\w+ (Complete|Incomplete)$/);
  const mark = rest.match(/^\w+ ([1-4][+−]?|Missing|Excused|blank)$/);
  if (rubric) {
    a.rubricId = 'r' + i;
    const marks = rubric[1].split(' & ');
    out.rubric = {
      id: a.rubricId,
      name: 'Rubric',
      tagIds: [],
      criteria: marks.map((_, c) => ({ id: a.rubricId + '-c' + c, name: 'Criterion ' + (c + 1), tagIds: [] })),
    };
    marks.forEach((m, c) => give(out.rubric.criteria[c].id, m));
  } else if (points || done) {
    a.scoreMode = done ? 'complete' : 'points';
    a.maxPoints = done ? 1 : Number(points[2]);
    const score = done ? (done[1] === 'Complete' ? 1 : 0) : points[1];
    const tagId = out.competency ? 't-' + out.competency : 'overall';
    if (STATUS[score]) out.status = STATUS[score];
    else if (score !== 'blank') out.entries.push({ assessmentId: id, tagId, date: a.date, score: Number(score) });
  } else if (mark) {
    out.competency = out.competency || 'Skill';
    give('t-' + out.competency, mark[1]);
  } else throw new Error("Can't read the work: " + text);
  a.tagIds = out.competency ? ['t-' + out.competency] : [];
  return out;
}

// The Work cell: pieces, or "Tests 60%: pieces" for each category.
function readWork(text) {
  const categories = [];
  const pieces = [];
  text.split(/\s*<br>\s*/).forEach(line => {
    const head = line.match(/^(\w+) (\d+)%(, average of percentages)?: (.+)$/);
    if (head)
      categories.push({
        id: 'cat-' + head[1],
        name: head[1],
        weight: Number(head[2]),
        calcMode: head[3] ? 'percent' : 'points',
      });
    (head ? head[4] : line)
      .split('; ')
      .forEach(p => pieces.push(readPiece(p, pieces.length, head ? 'cat-' + head[1] : null)));
  });
  return { categories, pieces };
}

// "Letter, Grade 11, BC Letter Bands" → the course and its settings.
function readClass(text) {
  const [style, grade, ...settings] = text.split(', ');
  const system = style.toLowerCase();
  if (!['proficiency', 'letter', 'both'].includes(system)) throw new Error("Can't read the grading style: " + text);
  if (!/^Grade \d+$/.test(grade)) throw new Error("Can't read the grade: " + text);
  const config = {};
  settings.forEach(s => {
    const decay = s.match(/^Decaying Average (\d+)%$/);
    const last = s.match(/^last (\d+) scores$/);
    const start = s.match(/^Proficient starts at (\d+)%$/);
    if (s === 'BC Letter Bands') config.gradingScale = { ...DEFAULT_GRADING_SCALE, percents: BC_LETTER_BAND_PERCENTS };
    else if (s === 'one decimal') config.roundPercent = false;
    else if (s === 'whole %') config.roundPercent = true;
    else if (METHODS[s]) config.calcMethod = METHODS[s];
    else if (decay) Object.assign(config, { calcMethod: 'decayingAvg', decayWeight: Number(decay[1]) / 100 });
    else if (last) config.recentScoreLimit = Number(last[1]);
    else if (start)
      config.gradingScale = {
        ...DEFAULT_GRADING_SCALE,
        boundaries: DEFAULT_GRADING_SCALE.boundaries.map(b =>
          b.proficiency === 3 ? { ...b, min: Number(start[1]) } : b,
        ),
      };
    else throw new Error("Can't read the class setting: " + s);
  });
  return { course: { id: CID, name: 'Class', gradingSystem: system, gradeLevel: grade.slice(6) }, config };
}

/* ── Running a row ───────────────────────────────────────────── */

function setUpClass(classText, workText, terms) {
  const { course, config } = readClass(classText);
  const { categories, pieces } = readWork(workText);
  const names = [...new Set(pieces.map(p => p.competency).filter(Boolean))];
  const statuses = {};
  pieces.forEach(p => {
    if (p.status) statuses[SID + ':' + p.assessment.id] = p.status;
  });
  clearClass(CID);
  seedClass(CID, {
    students: [{ id: SID, firstName: 'Sam', lastName: 'Lee' }],
    assessments: pieces.map(p => p.assessment),
    scores: { [SID]: pieces.flatMap(p => p.entries) },
    statuses,
    rubrics: pieces.map(p => p.rubric).filter(Boolean),
    categories,
    overrides: {},
    termRatings: {},
    learningMaps: {
      subjects: [{ id: 'subj', name: 'Course' }],
      competencyGroups: [],
      sections: names.map(n => ({ id: n, name: n, subject: 'subj', tags: [{ id: 't-' + n, label: n }] })),
    },
    courseConfigs: { ...config, reportingTerms: terms },
  });
  COURSES[CID] = course;
  clearProfCache();
}

// "Report 1 on Nov 27, marked IE" → the day it is, the report open, and whether its letter is set to IE.
function readWhen(readOn) {
  const m = readOn.match(/^(?:Report ([12]) on )?(\w+ \d+)(, no terms set)?(, marked IE)?$/);
  if (!m) throw new Error("Can't read the day: " + readOn);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(day(m[2]) + 'T12:00:00-07:00'));
  return { report: m[1] || null, terms: m[3] ? [] : TERMS, isIE: Boolean(m[4]) };
}

// The grade as the class shows it, on the day and in the report "Read on" names.
function gradeShown(classText, workText, readOn) {
  const { report, terms, isIE } = readWhen(readOn);
  setUpClass(classText, workText, terms);
  if (isIE) _cache.termRatings[CID] = { [SID]: { ['term-' + report]: { reportingBasis: 'ie' } } };
  setActiveTerm(CID, report);
  return studentGradeSummary(CID, SID, report ? 'term-' + report : null).text;
}

const gradeRow = row => {
  expect(gradeShown(row.Class, row.Work, row['Read on'] || DEFAULT_DAY)).toBe(answer(row.Grade));
};
// An average level from the table; "none" is no level.
const average = text => (text === 'none' ? 0 : Number(text));
const levelIn = (classText, value) => {
  setUpClass(classText, 'Lab blank', TERMS);
  return formatLevel(CID, value);
};

const RUN = {
  1: row => {
    const value = average(row.Average);
    expect(levelIn('Proficiency, Grade 8', value)).toBe(answer(row['Prints as']));
    expect(levelWord(CID, value) || '—').toBe(answer(row.Word));
    expect(levelCode(value)).toBe(answer(row.Code));
    expect(nearestScoreLevelName(value) || '—').toBe(answer(row['Nearest step']));
  },
  2: row => {
    const mark = row.Mark;
    const given = { score: parseInt(mark, 10), mod: mark.endsWith('+') ? 1 : mark.endsWith('−') ? -1 : 0 };
    expect(scoreLevelText(given.score, given.mod)).toBe(answer(row.Name));
    expect(gradeShown('Both, Grade 11', 'Lab ' + mark, DEFAULT_DAY)).toBe(answer(row['Level ÷ 4']));
    expect(gradeShown('Both, Grade 11, BC Letter Bands', 'Lab ' + mark, DEFAULT_DAY)).toBe(
      answer(row['BC Letter Bands']),
    );
  },
  3: row => {
    const value = average(row.Average);
    expect(levelIn('Proficiency, Grade 11', value)).toBe(answer(row.Proficiency));
    expect(levelIn('Letter, Grade 11', value)).toBe(answer(row.Letter));
    expect(levelIn('Both, Grade 11', value)).toBe(answer(row.Both));
    expect(levelIn('Letter, Grade 11, BC Letter Bands', value)).toBe(answer(row['Letter, BC Letter Bands']));
  },
  4: row => {
    const work = 'Test ' + row.Score + '/100';
    expect(gradeShown('Letter, Grade 11', work, DEFAULT_DAY)).toBe(answer(row['Whole % class']));
    expect(gradeShown('Letter, Grade 11, one decimal', work, DEFAULT_DAY)).toBe(answer(row['One-decimal class']));
  },
};

/* ── The same, on the live site ──────────────────────────────── */

const openLive = (classText, workText, { terms, report, isIE }) =>
  openRow({ ...readClass(classText), ...readWork(workText), terms, ieOn: isIE ? Number(report) : null });

async function liveGrade(classText, workText, readOn = DEFAULT_DAY) {
  const when = readWhen(readOn);
  await openLive(classText, workText, when);
  return overallOn(when.report && Number(when.report));
}
const liveLevel = async (classText, value) => {
  await openLive(classText, 'Lab blank', readWhen(DEFAULT_DAY));
  return levelOnScreen(value);
};

const liveRow = async row => {
  expect(await liveGrade(row.Class, row.Work, row['Read on'])).toBe(answer(row.Grade));
};
// Sections 1 and 3 start from an average, which no one set of marks gives: it is put to the open class to write.
const RUN_LIVE = {
  1: async row => {
    const value = average(row.Average);
    expect(await liveLevel('Proficiency, Grade 8', value)).toBe(answer(row['Prints as']));
    expect(levelWords(value)).toEqual({
      word: answer(row.Word),
      code: answer(row.Code),
      step: answer(row['Nearest step']),
    });
  },
  2: async row => {
    const work = 'Lab ' + row.Mark;
    expect(await liveGrade('Both, Grade 11', work)).toBe(answer(row['Level ÷ 4']));
    expect(markName()).toBe(answer(row.Name));
    expect(await liveGrade('Both, Grade 11, BC Letter Bands', work)).toBe(answer(row['BC Letter Bands']));
  },
  3: async row => {
    const value = average(row.Average);
    expect(await liveLevel('Proficiency, Grade 11', value)).toBe(answer(row.Proficiency));
    expect(await liveLevel('Letter, Grade 11', value)).toBe(answer(row.Letter));
    expect(await liveLevel('Both, Grade 11', value)).toBe(answer(row.Both));
    expect(await liveLevel('Letter, Grade 11, BC Letter Bands', value)).toBe(answer(row['Letter, BC Letter Bands']));
  },
  4: async row => {
    const work = 'Test ' + row.Score + '/100';
    expect(await liveGrade('Letter, Grade 11', work)).toBe(answer(row['Whole % class']));
    expect(await liveGrade('Letter, Grade 11, one decimal', work)).toBe(answer(row['One-decimal class']));
  },
};

const MATH = [
  ['layer/grades/, as a teacher’s screen has it', RUN_LIVE, liveRow],
  ['shared/calc.ts', RUN, gradeRow],
];

describe.each(MATH)('BC rules table (tests/bc-rules/cases.md): %s', (_name, special, usual) => {
  afterEach(() => {
    closeRow();
    setActiveTerm(CID, null);
    clearClass(CID);
    clearProfCache();
    localStorage.clear();
    vi.useRealTimers();
  });

  Object.entries(SECTIONS).forEach(([n, { title, rows }]) => {
    describe(title, () => {
      rows.forEach(row => {
        const id = row['#'];
        const said = Object.entries(row)
          .filter(([head]) => head !== '#' && head !== 'How it is worked out')
          .map(([, cell]) => cell.replaceAll('**', ''))
          .join(' | ');
        const run = KNOWN.includes(id) ? it.fails : it;
        run(id + ': ' + said, () => (special[n] || usual)(row));
      });
    });
  });
});

describe('The table itself', () => {
  it('every row has its own number, and every known disagreement is a row', () => {
    const ids = Object.values(SECTIONS).flatMap(s => s.rows.map(r => r['#']));
    expect(Object.keys(SECTIONS)).toHaveLength(12);
    expect(new Set(ids).size).toBe(ids.length);
    KNOWN.forEach(id => expect(ids).toContain(id));
  });
});
