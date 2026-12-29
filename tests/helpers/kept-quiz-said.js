/**
 * What the new app reads of a quiz (data-api/quizzes.ts, quizQuestions.ts), in the words the old computer app had for it in
 * tests/fixtures/old-answers/.
 */
const STATUS = { missing: 'Missing', excused: 'Excused' };
const MARKS = {
  ...{ right: 'Right', partly: 'Partly Right', wrong: 'Not Right' },
  ...{ waiting: 'Not Assessed Yet', out: 'Doesn’t count' },
};
const BACK = { nothing: 'Fixed', half: 'Half Back', all: 'All Back' };
const FIXED = { right: back => `${BACK[back]} `, wrong: () => 'Fix Not Right ', ignored: () => '' };
const LEVEL_STATES = { notSent: 'not_sent', waiting: 'waiting', tooFew: 'too_few', level: 'level' };

/** What is saved, else what is suggested, as the old card showed them. */
const shownOf = given => given && (given.saved ?? given.suggested);
const kindOf = ({ saved }) => (saved === null ? 'suggested' : 'saved');
const hasTotal = ({ state }) => state === 'marked' || state === 'nothingCounts';
const boxOf = ({ score, outOf, percent }, kind) => `${score} / ${outOf} ${percent} ${kind}`;
/** Only what is there: the old answers leave out whatever was blank. */
const filled = row =>
  Object.fromEntries(
    Object.entries(row).filter(([, value]) => value !== '' && !(Array.isArray(value) && !value.length)),
  );

function figureOf({ result, points, levelName, isFullPoints }, fix, back) {
  if (result === 'waiting') return 'To Assess';
  if (result === 'out') return 'Doesn’t Count';
  if (result === 'level') return levelName;
  return (fix ? FIXED[fix.result](back) : '') + (isFullPoints ? 'Full Points for Everyone ' : '') + points;
}

function answerWords({ scoring, pointsBack }) {
  const isComplete = scoring === 'complete';
  return ({ number, prompt, said, mark, fix }) =>
    [
      `Question ${number} ${prompt}`,
      isComplete ? '' : mark.result === 'level' ? mark.levelName : MARKS[mark.result],
      isComplete ? '' : figureOf(mark, fix, pointsBack),
      said.replace(/\s+/g, ' ').trim() || (isComplete ? 'Left Blank' : 'No answer'),
      isComplete ? '' : mark.rightAnswer,
      fix ? [fix.said || 'No answer', fix.why, fix.result].join(', ') : '',
    ].join(' | ');
}

function listFigure(student) {
  const { status, writesLater, tries, isReopened, isAnswering, complete, score } = student;
  if (STATUS[status]) return STATUS[status];
  if (writesLater) return writesLater;
  if (!tries.length) return isReopened ? 'Reopened' : isAnswering ? 'Answering Now' : 'Not Sent';
  if (complete?.blanks && complete.saved === null) return `${complete.blanks} Blank${complete.blanks > 1 ? 's' : ''}`;
  if (complete) return shownOf(complete) ? 'Complete' : 'Incomplete';
  return hasTotal(student) && shownOf(score) ? `${shownOf(score).score} / ${shownOf(score).outOf}` : 'To Assess';
}

// With no points to be out of, the old card said to assess "Question 0".
const toAssessIn = ({ toAssess }) => `Assess Question ${toAssess?.number ?? 0}`;

const levelWords = (student, { name, state, evidence }, words) =>
  [name, state === 'waiting' ? toAssessIn(student) : words, state === 'tooFew' ? 'Too Few Questions' : evidence].join(
    ' | ',
  );

function levelsShown(student) {
  return student.levels.map(level => {
    const shown = shownOf(level);
    return levelWords(student, level, shown ? `${shown.words} ${kindOf(level)}` : '');
  });
}

function totalOf({ scoring }, student) {
  const { tries, status, score } = student;
  if (!tries.length || status === 'excused' || scoring === 'complete') return '';
  if (scoring !== 'points') return student.total;
  const shown = hasTotal(student) && shownOf(score);
  return shown ? `${shown.score} / ${shown.outOf} · ${shown.percent}` : '';
}

/** What the old card and Results Screen showed of a try sent by one who isn't Missing or Excused. */
function sentSays(quiz, student) {
  const { scoring } = quiz;
  const { tries, firstTry, levels, score, complete, state } = student;
  const shown = hasTotal(student) && shownOf(score);
  const others = tries.filter(({ number }) => number !== firstTry);
  return {
    levels: levelsShown(student),
    score: scoring !== 'points' ? '' : shown ? boxOf(shown, kindOf(score)) : toAssessIn(student),
    complete: complete ? `${shownOf(complete) ? 'Complete' : 'Incomplete'} ${kindOf(complete)}` : '',
    answers: tries.find(({ number }) => number === firstTry).answers.map(answerWords(quiz)),
    saved: [
      ...levels.flatMap(({ saved }, at) => (saved ? [`${at} ${saved.words}`] : [])),
      ...(score?.saved ? [score.saved.score] : []),
    ],
    ...(others.length && {
      otherTries: Object.fromEntries(others.map(({ number, answers }) => [number, answers.map(answerWords(quiz))])),
    }),
    isWaiting: state === 'waiting',
  };
}

export function studentSays(quiz, student) {
  const { scoring, counts } = quiz;
  const { tries, isSetAside, countedTry, firstTry, total } = student;
  const isOpen = tries.length > 0 && !isSetAside;
  const sent = isOpen ? sentSays(quiz, student) : {};
  return filled({
    figure: scoring === 'levels' && isOpen ? total || 'To Assess' : listFigure(student),
    total: totalOf(quiz, student),
    tries: tries.length > 1 ? `${counts === 'best' ? 'Best' : 'Latest'} of ${tries.length} Tries` : '',
    ...{ ...sent, isWaiting: '' },
    counted: countedTry,
    first: firstTry,
    states: student.levels.map(({ state }) => LEVEL_STATES[state]),
  });
}

/** What is suggested where a grade is saved too, as the old card showed it with nothing saved. */
export function suggestionSays(student) {
  const { levels, score, complete } = student;
  return filled({
    levels: levels.map(level => {
      const evidence = level.state === 'level' ? level.evidence : '';
      const words = level.suggested ? `${level.suggested.words} suggested` : '';
      return levelWords(student, { ...level, evidence }, words);
    }),
    score: score?.suggested ? boxOf(score.suggested, 'suggested') : '',
    complete: complete ? `${complete.suggested ? 'Complete' : 'Incomplete'} suggested` : '',
  });
}

/* ── By Question ── */

const rowSays = row => [
  ...[row.words, row.points, row.who.map(({ id }) => id).join(' '), row.canCount],
  ...[row.counted, row.others.map(rowSays)],
];

/** Its rows, but for answers of other tries, which the old card did not list. */
export const questionSays = ({ right, assessed, answered, rows, once }) => ({
  ...{ right, assessed, answered },
  rows: rows.map(rowSays),
  once: once.filter(({ who }) => !who[0].otherTry).map(rowSays),
});
