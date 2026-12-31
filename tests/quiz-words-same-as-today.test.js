/**
 * A grade: what the quiz screens say of an answer, on made-up quizzes. Right, Partly or Not Right, and which part was wrong,
 * in By Student, By Question and Class Results, in Test an Answer and in a points box, against shared/calc.ts. What Class
 * Results counts of each question is worked out here from calc.ts's marks.
 *
 * One difference, decided (docs/decisions/2026-12-27-grade-code-rewritten.md, 4): a Blanks, Matching or Ordering question
 * worth 0 points reads as it was answered. What it should read is worked out by calc.ts as if it were worth 1.
 * FC_RUNS and FC_SEED: how many, and which. With FC_RUNS it says how many it compared.
 */
import './setup.js';
import { expect, it, vi } from 'vitest';
import { dice } from './helpers/odd-graded-class.js';
import { asCalcReads, oddQuestions, oddSettings, oddTries } from './helpers/odd-quiz.js';
import { noteChoice } from '../data-api/changes.ts';
import { quizPointsStepped, quizPointsTyped } from '../data-api/quizGrading.ts';
import { readQuizQuestions } from '../data-api/quizQuestions.ts';
import { readQuestionResults } from '../data-api/quizResults.ts';
import { triesOf } from '../data-api/quizTries.ts';
import { testAnswer } from '../data-api/quizTyped.ts';
import { suggest } from '../layer/grades/quiz-scores.ts';
import { scaleFrom } from '../layer/grades/scale.ts';
import * as calc from '../shared/calc.ts';

const shown = vi.hoisted(() => ({ model: null }));
/* The live site's own marks (data-api/quizModel.ts), of a quiz made here and not in a class. */
vi.mock('../data-api/quizModel.ts', async () => ({
  ...(await import('../data-api/quizModel.ts')),
  modelOf: () => shown.model,
  passagesOf: () => [],
  aloneOn: () => [],
}));

const RUNS = Number(process.env.FC_RUNS || 150);
const SEED = Number(process.env.FC_SEED || 20261230);
const IDS = ['a', 'b', 'c', 'd'];
const PARTS = ['blanks', 'match', 'order'];

/* ── A made-up class ── */

/** What an answer can be besides what `say` gives: nothing in it, a part twice or not the question's, spaces around it. */
function odd(d, { kind }, said) {
  if (d.chance(70)) return said;
  if (kind === 'order')
    return d.of([
      [],
      IDS.toReversed(),
      ['a', 'a', 'b', 'c'],
      ['a', 'b'],
      ['a', 'x', 'b', 'c', 'd'],
      ['b', 'c', 'd', 'a'],
    ]);
  if (kind === 'choice') return d.of([[], ['a', 'a'], ['a', 'b', 'c', 'd'], ['x']]);
  if (kind === 'match') return d.of([{}, { a: 'a' }, { a: 'a', b: 'a', c: 'a' }, { a: 'b', b: 'b', c: 'c', z: 'a' }]);
  if (kind === 'blanks')
    return d.of([
      {},
      { a: ' ' },
      { a: '  Mitosis  ', b: ' élan\u00a0 vital', c: 'mitosis' },
      { ...said, z: 'mitosis' },
    ]);
  if (kind === 'short' || kind === 'text') return d.of(['   ', '  mitosis ', 'Élan\u00a0vital', 'mitosis mitosis']);
  return kind === 'number' ? d.of(['', ' 2.25 ', 2.25]) : said;
}

function oddClass(d) {
  const questions = oddQuestions(d, { worth: [1, 1, 2, 3, 0.5, 2.5, 0, 0] });
  const settings = oddSettings(d, questions);
  const students = Array.from({ length: 1 + d.below(6) }, (_, i) => {
    const own = oddTries(d, questions, { odd: (question, said) => odd(d, question, said) });
    const named = id => `s${i}${id}`;
    return {
      sid: `s${i}`,
      tries: own.tries.map(each => ({ ...each, id: named(each.id) })),
      parts: own.parts.map(each => ({ ...each, try: named(each.try) })),
    };
  });
  return { questions, students, ...settings };
}

/* ── The class as the screens read it, marked by either ── */

const CHOICES = IDS.map(id => ({ id, text: `Choice ${id}` }));
const forScreens = asked => ({
  ...asked,
  prompt: `Which, ${asked.id}?`,
  choices: ['choice', 'match', 'order'].includes(asked.kind) ? CHOICES : null,
});

function modelWith({ settings, piece }, asked, students) {
  const tags = piece.competencies.map(id => ({ id, name: `Competency ${id}` }));
  const quiz = { ...settings, corrections: settings.corrections };
  return { cid: 'c', aid: 'q', a: {}, points: piece.scoring !== 'levels', quiz, questions: asked, tags, students };
}
const studentWith = (sid, row, sug) => ({
  sid,
  name: sid,
  first: sid,
  status: null,
  row,
  sug,
  cells: sug.competencies,
});

/** As the live site has it: layer/grades/ marks it, laid out as data-api/quizModel.ts does. */
function live(made) {
  const { questions, students, settings, piece, boundaries } = made;
  const quiz = { settings, questions, piece, scale: scaleFrom({ boundaries }) };
  let asked = [];
  const rows = students.map(({ sid, tries, parts }) => {
    const read = asCalcReads({ ...made, tries, parts });
    asked = read.asked.map(forScreens);
    const now = suggest(quiz, tries, { parts: Object.fromEntries(parts.entries()) });
    const marked = now.tries.map(({ try: id, fixed, ...rest }) => ({
      ...rest,
      attempt_id: id,
      try: tries.find(each => each.id === id).place,
      fixed: Object.fromEntries(Object.entries(fixed).map(([q, isBack]) => [q, isBack ? 'back' : 'not_right'])),
    }));
    const counted = marked.find(each => each.attempt_id === now.counted?.try) ?? null;
    const competencies = now.competencies.map(({ competency, points, levels, state, level }) => ({
      ...{ tagId: competency, state: state === 'scored' ? 'level' : state, level, levels },
      ...{ earned: points?.earned ?? 0, possible: points?.possible ?? 0, fromPoints: points !== null, held: null },
    }));
    return studentWith(
      sid,
      { tries: read.sent.filter(each => each.sent_at) },
      { tries: marked, counted, competencies },
    );
  });
  return modelWith(made, asked, rows);
}

const isInParts = ({ kind, points }) => points === 0 && PARTS.includes(kind);
/** The teacher said what these come to, however they were answered. */
const isTold = (question, review) =>
  question.for_everyone || ['right', 'out', 'changed', 'answer'].includes(review?.reason);

/** As calc.ts marks it. The questions in the one decided difference are marked as if worth 1, and earn their 0. */
function todays(made) {
  let asked = [];
  const rows = made.students.map(({ sid, tries, parts }) => {
    const read = asCalcReads({ ...made, tries, parts });
    asked = read.asked.map(forScreens);
    const own = calc.quizSuggestions(asked, null, read.sent, read.set, read.scale);
    const raised = asked.map(each => (isInParts(each) ? { ...each, points: 1 } : each));
    const asWorth1 = calc.quizSuggestions(raised, null, read.sent, read.set, read.scale);
    const marks = own.tries.map((each, at) => {
      const { reviews } = read.sent.find(({ attempt_id: id }) => id === each.attempt_id);
      const questions = Object.fromEntries(
        asked.map(question => {
          const { id } = question;
          const isDecided =
            isInParts(question) &&
            !isTold(
              question,
              reviews.find(r => r.question_id === id),
            );
          const { result } = asWorth1.tries[at].questions[id];
          return [id, isDecided ? { earned: 0, result } : each.questions[id]];
        }),
      );
      return { ...each, questions, was: each.questions };
    });
    const counted = marks.find(({ attempt_id: id }) => id === own.counted?.attempt_id) ?? null;
    return studentWith(sid, { tries: read.sent.filter(each => each.sent_at) }, { ...own, tries: marks, counted });
  });
  return modelWith(made, asked, rows);
}
/** One try's answer as if the question were not dropped or given to everyone, with the same difference. */
function plainly(question, sent) {
  const { reviews } = sent;
  const asked = { ...question, for_everyone: null };
  const isDecided =
    isInParts(question) &&
    !isTold(
      asked,
      reviews.find(each => each.question_id === question.id),
    );
  const worth = isDecided ? { ...asked, points: 1 } : asked;
  const { questions } = calc.quizSuggestions([worth], null, [sent], { tries: 1, scoring: 'points' }).counted;
  const mark = questions[question.id];
  return isDecided ? { ...mark, earned: 0 } : mark;
}

/* ── What each says ── */

const count = { answers: 0, words: 0, rows: 0, scores: 0, questions: 0 };
function said(was, now, question) {
  count.answers += 1;
  if (was === now) return false;
  expect([question.points, PARTS.includes(question.kind)], `${question.kind}: ${was} is now ${now}`).toEqual([0, true]);
  count.words += 1;
  return true;
}

/** By Student. */
function sameAnswers(made, today, now) {
  const isByLevels = made.piece.scoring === 'levels';
  now.students.forEach((student, at) => {
    const old = today.students[at];
    const { tries, levels } = triesOf(now, isByLevels, student);
    tries.forEach(({ answers, points }, i) => {
      const marks = old.sug.tries[i];
      expect(points).toBe(`${formatPoints(marks.earned)} / ${formatPoints(marks.possible)}`);
      count.scores += 1;
      answers.forEach(({ id, mark, fix }) => {
        const question = today.questions.find(each => each.id === id);
        expect([mark.result, mark.level], JSON.stringify([question, marks.questions[id]])).toEqual([
          marks.questions[id].result,
          marks.questions[id].level ?? 0,
        ]);
        said(marks.was[id].result, mark.result, question);
        expect(student.sug.tries[i].questions[id].earned).toBe(marks.was[id].earned);
        count.scores += 1;
        expect(mark.points).toBe(
          calc.quizByLevel(question) ? '' : `${formatPoints(marks.was[id].earned)} / ${formatPoints(question.points)}`,
        );
        if (fix) expect(fix.result).toBe({ back: 'right', not_right: 'wrong' }[marks.fixed[id]] ?? 'ignored');
      });
    });
    if (!isByLevels) return;
    expect(student.cells.map(({ state, level }) => [state, level])).toEqual(
      old.cells.map(({ state, level }) => [state, level]),
    );
    count.scores += student.cells.length;
    expect(levels.map(({ evidence }) => evidence)).toEqual(
      old.sug.competencies.map(cell => {
        const { points, levels: given } = calc.quizCompetencyEvidence(cell);
        const words = given.map(level => scoreLevelText(level));
        const all = points ? [`${formatPoints(points.earned)} / ${formatPoints(points.possible)}`, ...words] : words;
        return cell.state === 'level' ? all.join(' · ') : '';
      }),
    );
  });
}

/** The try each student's answers are read from: the one that counts, else the last with an answer to assess, else the last. */
const firstTries = ({ students }) =>
  students.flatMap(({ row, sug }) => {
    const first = sug.counted ?? sug.tries.findLast(({ waiting }) => waiting > 0) ?? sug.tries.at(-1);
    return first ? [{ marks: first, sent: row.tries.find(({ attempt_id: id }) => id === first.attempt_id) }] : [];
  });
const answerOf = ({ sent }, { id }) => sent.answers.find(({ question_id: of }) => of === id)?.answer;

/** What answers in one row read: by their points, or, where the question is worth none, by how they were
    all answered. Where they were answered differently it reads as it did. */
function rowReads(question, marks, plain) {
  const live = marks.filter(({ result }) => result !== 'out');
  const points = [...new Set(live.map(({ result, earned }) => (result === 'waiting' ? null : earned)))];
  const shared = points.length === 1 ? points[0] : null;
  const results = [...new Set(live.map(({ result }) => result))];
  const today = calc.quizByLevel(question) ? marks[0].result : (plain ?? calc.quizResult(shared, question.points));
  if (!live.length) return { points: null, today: 'out', result: 'out' };
  if (!isInParts(question) || plain) return { points: shared, today, result: today };
  return { points: shared, today, result: results.length === 1 ? results[0] : today };
}

/** By Question. */
function sameRows(today) {
  const tries = today.students.flatMap(({ row, sug }) =>
    sug.tries.map(marks => ({ marks, sent: row.tries.find(({ attempt_id: id }) => id === marks.attempt_id) })),
  );
  const at = id => tries.find(({ marks }) => marks.attempt_id === id);
  const first = firstTries(today);
  readQuizQuestions('c', 'q').forEach((question, place) => {
    const asked = today.questions[place];
    const markOf = each => each.marks.questions[asked.id];
    const rows = [...question.rows, ...question.once];
    const isFixed = asked.for_everyone && asked.kind !== 'text';
    for (const row of rows.flatMap(each => [each, ...each.others])) {
      const who = row.who.map(({ attemptId }) => at(attemptId));
      // The answer alone, with nothing the teacher gave it.
      const answers = who[0].sent.answers.map(({ question_id, answer }) => ({ question_id, answer }));
      const key = { reviews: [], answers, attempt_id: '', try: 1, sent_at: 'key' };
      const reads = rowReads(asked, who.map(markOf), isFixed ? plainly(asked, key).result : null);
      expect([row.result, row.points], JSON.stringify(asked)).toEqual([reads.result, reads.points]);
      if (said(reads.today, row.result, asked)) count.rows += 1;
    }
    const shown = rows.flatMap(({ who }) => who.filter(({ otherTry }) => !otherTry).map(({ attemptId }) => attemptId));
    expect(shown.toSorted()).toEqual(first.map(({ marks }) => marks.attempt_id).toSorted());
    const results = first.map(each => markOf(each).result);
    const assessed = results.filter(each => each !== 'waiting' && each !== 'out');
    expect([question.right, question.assessed, question.answered]).toEqual([
      assessed.filter(each => each === 'right').length,
      assessed.length,
      first.length,
    ]);
  });
}

const textOf = id => CHOICES.find(each => each.id === id)?.text ?? '—';
/** The parts of an answer its key doesn't take, each by what makes two the same, and in words. */
function wrongParts(question, answer) {
  const { kind, key, body } = question;
  if (!answer) return [];
  if (kind === 'order') {
    if (answer.length !== IDS.length || answer.toSorted().join() !== IDS.join()) return [];
    const { ids } = calc.quizOrderRight(question, answer, key);
    const steps = answer.slice(0, -1).map((id, i) => [id, answer[i + 1]]);
    return steps.filter(([id]) => !ids.includes(id)).map(([id, next]) => [`${id}|${next}`, `${textOf(id)} → ${textOf(next)}`]); // prettier-ignore
  }
  const isMatch = kind === 'match';
  const { ids } = (isMatch ? calc.quizMatchRight : calc.quizBlanksRight)(question, answer, key);
  const all = isMatch ? body.items.map(({ id }) => id) : body.parts.flatMap(part => part.id ?? []);
  return all.flatMap(id => {
    const typed = isMatch ? answer[id] : quizAnswerText(answer[id]);
    if (!typed || ids.includes(id)) return [];
    return [isMatch ? [`${id}|${typed}`, `${id} → ${textOf(typed)}`] : [`${id}|${calc.quizSpelled(typed, key.rules)}`, typed]]; // prettier-ignore
  });
}
/** The wrong part picked most, the first met of two alike. */
function mostWrong(question, tries) {
  const by = new Map();
  for (const [key, words] of tries.flatMap(each => wrongParts(question, answerOf(each, question))))
    by.set(key, { words: by.get(key)?.words ?? words, count: (by.get(key)?.count ?? 0) + 1 });
  return [...by.values()].sort((one, other) => other.count - one.count)[0] ?? null;
}

/** Class Results. */
function sameResults(today) {
  const first = firstTries(today);
  readQuestionResults('c', 'q').forEach((shownAs, place) => {
    const question = today.questions[place];
    const given = question.for_everyone === 'full_points';
    const marked = first.map(each => {
      const mark = each.marks.questions[question.id];
      return { ...each, mark: given && mark.result !== 'out' ? plainly(question, each.sent) : mark };
    });
    const many = result => marked.filter(({ mark }) => mark.result === result).length;
    const [right, partly, wrong] = [many('right'), many('partly'), many('wrong')];
    const isByLevel = calc.quizByLevel(question);
    const all = right + partly + wrong;
    const { number, levels, percent } = shownAs;
    const counts = [shownAs.right, shownAs.partly, shownAs.wrong, shownAs.waiting];
    expect([number, ...counts], JSON.stringify(question)).toEqual([place + 1, right, partly, wrong, many('waiting')]);
    expect(percent).toBe(all && !isByLevel ? Math.round((100 * right) / all) : null);
    expect(levels.map(each => each.count)).toEqual(
      isByLevel ? [1, 2, 3, 4].map(level => marked.filter(({ mark }) => mark.level === level).length) : [],
    );
    count.questions += 1;
    if (PARTS.includes(question.kind))
      expect(shownAs.mostWrong).toEqual(
        mostWrong(
          question,
          marked.filter(({ mark }) => mark.result !== 'out'),
        ),
      );
    else expect(shownAs.mostWrong?.count ?? 0).toBeLessThanOrEqual(question.kind === 'text' ? 0 : wrong);
  });
}

/** Many made-up classes, each as calc.ts has it and as the screens are given it. */
function eachClass(check) {
  const d = dice(SEED);
  for (let run = 0; run < RUNS; run++) {
    const made = oddClass(d);
    const [today, now] = [todays(made), live(made)];
    shown.model = now;
    noteChoice();
    check(made, today, now);
  }
}
const tell = words => process.env.FC_RUNS && console.log(`Quizzes: ${RUNS}. ${words}`);

it('every answer says what it did, but one worth 0 in parts, which says how it was answered', () => {
  eachClass((made, today, now) => {
    sameAnswers(made, today, now);
    sameRows(today);
  });
  expect(count.rows).toBeGreaterThan(0);
  tell(
    `Answers compared: ${count.answers}. Words changed: ${count.words}, ${count.rows} of them rows of By Question. ` +
      `Scores compared: ${count.scores}. Changed: 0.`,
  );
});

it('Class Results counts who had each question right, partly right and wrong, and names the wrong part picked most', () => {
  eachClass((_made, today) => sameResults(today));
  tell(`Questions counted in Class Results: ${count.questions}. Changed: 0.`);
});

const flip = d => d.chance(50);
const WORDS = [
  'Élan vital',
  'elan vital',
  ' Élan  vital ',
  'e\u0301lan vital',
  'mitosis',
  'Mitosis ',
  'mi tosis',
  '',
  '  ',
];

it('Test an Answer says of a Short Answer what the key does', () => {
  const d = dice(SEED);
  for (let run = 0; run < RUNS * 10; run++) {
    const spelling = { ignoresCapitals: flip(d), ignoresSpaces: flip(d), ignoresAccents: flip(d) };
    const [answers, others, typed] = [[d.of(WORDS), d.of(WORDS)], d.of(['wrong', 'assess']), d.of(WORDS)];
    const rules = {
      ...{ ignore_caps: spelling.ignoresCapitals, ignore_spaces: spelling.ignoresSpaces },
      ...{ ignore_accents: spelling.ignoresAccents, others },
    };
    const kept = [...new Set(answers.map(each => quizAnswerText(each)).filter(Boolean))];
    expect(testAnswer({ answers, spelling, others }, typed), JSON.stringify({ kept, rules, typed })).toBe(
      calc.quizShortResult({ answer: kept, rules }, typed),
    );
  }
});

it('a points box keeps what is typed to the nearest half, and no more than the question is worth', () => {
  const d = dice(SEED);
  for (let run = 0; run < RUNS * 10; run++) {
    const [typed, worth] = [(d.below(1400) - 200) / 100, d.of([0, 0.5, 1, 2, 2.5, 10])];
    const kept = calc.quizGivenPoints(typed, String(worth));
    expect(quizPointsTyped(String(typed), worth).points).toBe(kept);
    expect(quizPointsStepped(String(typed), worth, 1)).toBe(calc.quizGivenPoints(kept + 0.5, String(worth)));
    expect(quizPointsStepped(String(typed), worth, -1)).toBe(calc.quizGivenPoints(kept - 0.5, String(worth)));
  }
});
