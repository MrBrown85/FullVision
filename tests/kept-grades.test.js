/**
 * A grade: every figure, level, letter and word layer/grades/ gives, on made-up classes and quizzes, is the one it
 * gave the day the old grade math was deleted. Until that day the old one had graded every class, and on these same
 * classes and quizzes the
 * two were compared and agreed (December 31 2026). tests/fixtures/kept-grades.json.gz holds the answers.
 *
 * It must pass unchanged in every pull request that does not say math in its title. To write the answers again, only in one
 * that does and that Colin reviews (CLAUDE.md, rule 2):
 *   UPDATE_KEPT_GRADES=1 npx vitest run tests/kept-grades.test.js
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { levelAt, letterAt, stepPercents, stored, toScale } from '../data-api/percentScale.ts';
import { quizPointsStepped, quizPointsTyped } from '../data-api/quizGrading.ts';
import { readQuizQuestions } from '../data-api/quizQuestions.ts';
import { readQuestionResults } from '../data-api/quizResults.ts';
import { triesOf } from '../data-api/quizTries.ts';
import { testAnswer } from '../data-api/quizTyped.ts';
import { competenciesScored } from '../layer/grades/graded-class.ts';
import { openGrades } from '../layer/grades/grades.ts';
import { partsRight, spelled } from '../layer/grades/quiz-key.ts';
import { canAskByLevel, pointsToGive, resultOf } from '../layer/grades/quiz.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import {
  isProficient,
  isProficientPercent,
  isUnderPass,
  levelRead,
  nextLetter,
  scaleFrom,
} from '../layer/grades/scale.ts';
import { codeRead, percentText, shareText, tenthsOf, wordOf } from '../layer/grades/words.ts';
import { asNew, dice, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import { asScreensRead, oddQuestions, oddQuiz, oddSettings, oddTries } from './helpers/odd-quiz.js';
import { classShown, paper, pieceShown, studentShown, wordsShown } from './helpers/grades-shown.js';

const FILE = 'tests/fixtures/kept-grades.json.gz';
const isWriting = process.env.UPDATE_KEPT_GRADES === '1';
const kept = existsSync(FILE) ? JSON.parse(gunzipSync(readFileSync(FILE)).toString()) : {};
const plain = value => JSON.parse(JSON.stringify(value));

/** `answers` are those kept under `name`, in their order. */
function same(name, answers) {
  const now = plain(answers);
  if (isWriting) kept[name] = now;
  expect(now.length).toBe(kept[name].length);
  now.forEach((answer, at) => expect(answer, `${name} ${at}`).toEqual(kept[name][at]));
}
afterAll(() => {
  if (isWriting) writeFileSync(FILE, gzipSync(JSON.stringify(kept), { level: 9 }));
});

const shown = vi.hoisted(() => ({ model: null }));
/* The quiz screens' marks (data-api/quizModel.ts), of a quiz made here and not in a class. */
vi.mock('../data-api/quizModel.ts', async () => ({
  ...(await import('../data-api/quizModel.ts')),
  modelOf: () => shown.model,
  passagesOf: () => [],
  aloneOn: () => [],
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => vi.useRealTimers());

const times = (many, make) => Array.from({ length: many }, (_, at) => make(at));

/* ── Classes ── */

const endOf = (of, term) => of.terms.find(({ number }) => number === term)?.ends ?? null;

it('every figure and word a class is shown as', () => {
  const d = dice(20261228);
  const runs = times(150, () => {
    const odd = oddClass(d);
    const { of, kept: marks } = asNew(odd);
    const term = d.of([null, null, 1, 2]);
    const grades = openGrades(of, marks, { which: 'all', until: endOf(of, term) });
    return {
      words: wordsShown(grades),
      students: STUDENTS.map(student => studentShown(odd, grades, student, term)),
      work: odd.pieces.map(({ id }) => pieceShown(grades, id)),
      class: classShown(odd, grades, term),
    };
  });
  same('shown', runs);
});

const VIEWS = [
  { which: 'all', term: null },
  { which: 'all', term: 1 },
  { which: 'all', term: 2 },
  { which: 'returned', term: null },
  { which: 'all', term: null, isMissingLeftOut: true },
];

/** With no word, colour or rounding on it. */
function gradesOf({ settings, pieces }, grades, student) {
  const { level, percent, letter } = grades.course(student);
  const work = pieces.flatMap(({ id }) => grades.work.filter(piece => piece.id === id));
  return {
    course: [level, percent, letter].map(paper),
    overall: paper(grades.overall(student)),
    folders: settings.folders.map(({ id }) => paper(grades.folder(student, id))),
    competencies: settings.competencies.map(({ id }) => [
      paper(grades.competency(student, id)),
      paper(grades.workedOut(student, id)),
      grades.evidence(student, id).map(({ piece, value }) => [piece.id, paper(value)]),
    ]),
    work: work.map(a => [a.id, paper(grades.levelOn(student, a)), paper(grades.percentOf(student, [a]))]),
  };
}

it('every grade, in each report, of what was returned alone and with Missing left out', () => {
  const d = dice(20261227);
  const runs = times(150, () => {
    const odd = oddClass(d);
    const { of, kept: marks } = asNew(odd);
    return VIEWS.map(({ which, term, isMissingLeftOut }) => {
      const view = { which, until: endOf(of, term), leftOut: () => Boolean(isMissingLeftOut) };
      const grades = openGrades(of, marks, view);
      return STUDENTS.map(student => gradesOf(odd, grades, student));
    });
  });
  same('grades', runs);
});

/* ── The lines between one level or letter and the next: 2.44 is Developing and 2.45 Proficient ── */

const STEPS = [1, 4 / 3, 5 / 3, 2, 7 / 3, 8 / 3, 3, 10 / 3, 11 / 3, 4];
/** Every hundredth, each average of four steps, and a hair either side, as a computer's sums come out. */
const LEVELS = [
  ...times(401, at => at / 100),
  ...STEPS.flatMap(a => STEPS.flatMap(b => STEPS.map(c => (a + b + b + c) / 4))),
].flatMap(level => [level, level - 4e-16, level + 4e-16]);
/** Each whole score out of each total up to 60, and past full marks. */
const PERCENTS = times(60, at => at + 1).flatMap(outOf => times(outOf + 5, points => (points / outOf) * 100));

it('a level and a percent read as they did, at every line between two', () => {
  same('levels', LEVELS.map(level => [levelRead(level), isProficient(level), wordOf(level), codeRead(level), tenthsOf(level)])); // prettier-ignore
  same(
    'percents',
    PERCENTS.map(percent => {
      const nexts = [Math.round(percent), Math.round(percent * 10) / 10].map(nextLetter);
      return [letterAt(percent), isUnderPass(percent), isProficientPercent(percent), percentText(percent), ...nexts];
    }),
  );
  const shares = [...times(2001, at => at / 2000), 1 / 3, 0.0049999, -1];
  same('shares', shares.map(share => [shareText(share, true), shareText(share, false)])); // prettier-ignore
});

const STEP_KEYS = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'];
/** A scale as one may be kept: as text, past 100, with a + or − left out, its starts in any order. */
function oddScale(d) {
  const about = low => (d.chance(15) ? String(low + d.below(20)) : d.chance(5) ? 140 : low + d.below(200) / 10);
  const has = key => key.length === 1 || d.chance(50);
  const percents = Object.fromEntries(STEP_KEYS.filter(has).map(key => [key, about(STEP_KEYS.indexOf(key) * 9)]));
  const boundaries = [4, 3, 2, 1].map(level => ({ min: level === 1 ? 0 : about(level * 21), proficiency: level }));
  return { boundaries: d.chance(20) ? boundaries.reverse() : boundaries, percents, labels: null };
}

it('a class’s own scale: every step, and the level at every percent', () => {
  const runs = times(400, at => {
    const scale = toScale(oddScale(dice((at + 1) * 7919)));
    const steps = stepPercents(scale);
    const asked = [...steps, ...scale.starts, ...scale.starts.map(start => start - 0.1), 57.99999999999999, 104];
    return [steps, stored(scale), asked.map(percent => levelAt(percent, scale))];
  });
  same('scales', runs);
});

it('the competencies a rubric scores, each once', () => {
  const d = dice(20261230);
  const runs = times(300, () => {
    const ids = () => times(d.below(4), () => `t${d.below(5)}`);
    const [rows, competencies] = [times(d.below(5), ids), ids()];
    return competenciesScored({ rows: rows.map(own => ({ competencies: own })), competencies });
  });
  same('scored', runs);
});

/* ── Quizzes ── */

const quizOf = ({ settings, questions, piece, boundaries }) => ({ settings, questions, piece, scale: scaleFrom({ boundaries }) }); // prettier-ignore

it('what a quiz’s answers come to: each mark, each try, and the scores Confirm writes', () => {
  const kinds = ['proficiency', 'letter', 'both'].flatMap(style => ['levels', 'points', 'complete'].map(scoring => canAskByLevel(scoring, style))); // prettier-ignore
  same('byLevel', kinds);
  const d = dice(20261227);
  const runs = times(1500, () => {
    const quiz = oddQuiz(d);
    const { questions, tries, parts } = quiz;
    const [sent] = tries;
    return [
      suggest(quizOf(quiz), tries, { parts: Object.fromEntries(parts.entries()) }),
      questions.map(question => [
        partsRight(question, sent?.answers[question.id])?.right ?? null,
        question.kind === 'short' ? spelled(question.answer.answer[0], question) : null,
        [0.3, 1.25, 9].map(typed => pointsToGive(typed, question.points)),
        [0, 0.5, question.points].map(earned => resultOf(earned, question.points)),
      ]),
    ];
  });
  same('quizzes', runs);
});

const IDS = ['a', 'b', 'c', 'd'];
/** What an answer can be besides what `say` gives: nothing in it, a part twice or not the question's, spaces around it. */
function odd(d, { kind }, said) {
  if (d.chance(70)) return said;
  const others = {
    order: [[], IDS.toReversed(), ['a', 'a', 'b', 'c'], ['a', 'b'], ['a', 'x', 'b', 'c', 'd'], ['b', 'c', 'd', 'a']],
    choice: [[], ['a', 'a'], ['a', 'b', 'c', 'd'], ['x']],
    match: [{}, { a: 'a' }, { a: 'a', b: 'a', c: 'a' }, { a: 'b', b: 'b', c: 'c', z: 'a' }],
    blanks: [{}, { a: ' ' }, { a: '  Mitosis  ', b: ' élan\u00a0 vital', c: 'mitosis' }, { ...said, z: 'mitosis' }],
    short: ['   ', '  mitosis ', 'Élan\u00a0vital', 'mitosis mitosis'],
    number: ['', ' 2.25 ', 2.25],
  };
  const own = others[kind === 'text' ? 'short' : kind];
  return own ? d.of(own) : said;
}

const CHOICES = IDS.map(id => ({ id, text: `Choice ${id}` }));
const forScreens = asked => ({
  ...asked,
  prompt: `Which, ${asked.id}?`,
  choices: ['choice', 'match', 'order'].includes(asked.kind) ? CHOICES : null,
});

/** A quiz some students wrote, marked, as data-api/quizModel.ts lays it out for the screens. */
function oddModel(d) {
  const questions = oddQuestions(d, { worth: [1, 1, 2, 3, 0.5, 2.5, 0, 0] });
  const about = oddSettings(d, questions);
  const { settings, piece } = about;
  const quiz = quizOf({ questions, ...about });
  let asked = [];
  const students = times(1 + d.below(6), at => {
    const own = oddTries(d, questions, { odd: (question, said) => odd(d, question, said) });
    const [sid, named] = [`s${at}`, id => `s${at}${id}`];
    const tries = own.tries.map(each => ({ ...each, id: named(each.id) }));
    const parts = own.parts.map(each => ({ ...each, try: named(each.try) }));
    const read = asScreensRead({ questions, tries, parts });
    asked = read.asked.map(forScreens);
    const now = suggest(quiz, tries, { parts: Object.fromEntries(parts.entries()) });
    const marked = now.tries.map(({ try: id, fixed, ...rest }) => ({
      ...{ ...rest, attempt_id: id, try: tries.find(each => each.id === id).place },
      fixed: Object.fromEntries(Object.entries(fixed).map(([q, isBack]) => [q, isBack ? 'back' : 'not_right'])),
    }));
    const competencies = now.competencies.map(({ competency, points, levels, state, level }) => ({
      ...{ tagId: competency, state: state === 'scored' ? 'level' : state, level, levels },
      ...{ earned: points?.earned ?? 0, possible: points?.possible ?? 0, fromPoints: points !== null, held: null },
    }));
    const counted = marked.find(each => each.attempt_id === now.counted?.try) ?? null;
    const row = { tries: read.sent.filter(each => each.sent_at) };
    const sug = { tries: marked, counted, competencies };
    return { sid, name: sid, first: sid, status: null, row, sug, cells: competencies };
  });
  const tags = piece.competencies.map(id => ({ id, name: `Competency ${id}` }));
  const points = piece.scoring !== 'levels';
  return { cid: 'c', aid: 'q', a: {}, points, quiz: settings, questions: asked, tags, students };
}

it('what the quiz screens say of each answer: By Student, By Question and Class Results', () => {
  const d = dice(20261230);
  const runs = times(150, () => {
    shown.model = oddModel(d);
    noteChoice();
    const { points, students } = shown.model;
    return {
      students: students.map(student => triesOf(shown.model, !points, student)),
      questions: readQuizQuestions('c', 'q'),
      results: readQuestionResults('c', 'q'),
    };
  });
  same('quizScreens', runs);
});

const WORDS = ['Élan vital', 'elan vital', ' Élan  vital ', 'e\u0301lan vital', 'mitosis', 'Mitosis ', 'mi tosis', '', '  ']; // prettier-ignore
const flip = d => d.chance(50);

it('Test an Answer, and a points box to the nearest half', () => {
  const d = dice(20261230);
  const tested = times(1500, () => {
    const spelling = { ignoresCapitals: flip(d), ignoresSpaces: flip(d), ignoresAccents: flip(d) };
    const [answers, others, typed] = [[d.of(WORDS), d.of(WORDS)], d.of(['wrong', 'assess']), d.of(WORDS)];
    return testAnswer({ answers, spelling, others }, typed);
  });
  same('tested', tested);
  const other = dice(20261230);
  const typed = times(1500, () => {
    const [text, worth] = [String((other.below(1400) - 200) / 100), other.of([0, 0.5, 1, 2, 2.5, 10])];
    return [quizPointsTyped(text, worth), quizPointsStepped(text, worth, 1), quizPointsStepped(text, worth, -1)];
  });
  same('typed', typed);
});
