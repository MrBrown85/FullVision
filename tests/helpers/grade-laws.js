/**
 * What must hold of any class's grades, and a second grader worked from docs/decisions/topics/grades.md and not from
 * layer/grades/, so the two don't share a mistake. `broken` says what a made-up class breaks: [] is nothing.
 */
import { openGrades } from '../../layer/grades/grades.ts';
import { asNew, oddClass, STUDENTS } from './odd-graded-class.js';

const isNear = (one, other) => one === other || (one !== null && other !== null && Math.abs(one - other) < 1e-7);
const total = list => list.reduce((so, each) => so + each, 0);
/** [{ value, times }] → their average. Null: none. */
const averaged = list =>
  list.length ? total(list.map(({ value, times }) => value * times)) / total(list.map(({ times }) => times)) : null;

/* ── The second grader ── */

/** A mark as it is kept, read apart from the engine. */
function markOf(piece, kept, which, today) {
  const parts = which === 'all' ? Object.values(kept.parts) : (kept.returned.given ?? []);
  const put = parts.find(({ part }) => part === 'score')?.put;
  const levels = new Map();
  if (piece.scoring === 'levels')
    for (const { part, criterion, competency, put: is } of parts)
      if (part === 'level') {
        const sign = (is.level === 1 && is.sign < 0) || (is.level === 4 && is.sign > 0) ? 0 : is.sign;
        levels.set(criterion ?? competency ?? '', { level: is.level, sign, value: is.level + sign / 3 });
      }
  const isDone = put && (put.complete || put.points > 0) ? 1 : 0;
  return {
    status: kept.parts['status/']?.put ?? null,
    score: !put ? null : piece.scoring === 'complete' ? isDone : (put.points ?? null),
    ownOutOf: piece.scoring === 'complete' ? null : put?.outOf || null,
    levels,
    day: piece.date || kept.firstDay || today,
  };
}

const isPoints = ({ scoring }) => scoring === 'points' || scoring === 'complete';

function levelAt(percent, { starts }) {
  const read = Number(percent.toPrecision(12));
  for (const { min, level } of starts) if (read >= min) return level;
  return 1;
}

/** Class Settings' numbers as the rules read them: a step left out is a third of the way between its whole levels, and a
    whole level left out is its level out of 4. */
export function scaleRead({ boundaries, percents }) {
  const whole = level => percents[level] ?? level * 25;
  const step = key => {
    const level = Number(key[0]);
    if (key.length === 1) return whole(level);
    const next = key[1] === '+' ? level + 1 : level - 1;
    return percents[key] ?? whole(level) + (whole(next) - whole(level)) / 3;
  };
  const starts = boundaries.map(({ min, proficiency }) => ({ min, level: proficiency }));
  return {
    starts: starts.sort((one, other) => other.level - one.level),
    percents: ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'].map(step),
  };
}

/** The percent a level counts as: straight lines between the ten steps, 1 to 4, and down to 0 under 1. */
function percentFor(value, { percents }) {
  const at = (Math.min(4, Math.max(0, value)) - 1) * 3;
  if (at <= 0) return percents[0] * (1 + at / 3);
  const low = Math.min(8, Math.floor(at + 1e-9));
  return percents[low] + (percents[low + 1] - percents[low]) * (at - low);
}

/** A row's level as what it is worth: a + or − is a third of the way to the next. */
function worth({ points }, { level, sign }) {
  const here = points[level - 1];
  return here + ((points[level - 1 + sign] ?? here) - here) / 3;
}

function rowsScored({ rubric }, levels) {
  const scored = rubric.rows.filter(({ key }) => levels.has(key)).map(row => ({ row, mark: levels.get(row.key) }));
  const hasWeight = scored.some(({ row }) => row.weight > 0);
  return scored.map(each => ({ ...each, times: hasWeight ? each.row.weight : 1 }));
}

/** A whole rubric out of 4. */
const rubricOf4 = (piece, levels) =>
  averaged(
    rowsScored(piece, levels).map(({ row, mark, times }) => {
      const most = Math.max(...row.points);
      return { value: most > 0 ? (worth(row, mark) / most) * 4 : 0, times };
    }),
  );

/** What a piece gives in the course %: { got, of }. Null: it doesn't count. */
function pointsFor(piece, mark, scale) {
  if (piece.scoring === 'reading' || mark.status === 'excused') return null;
  const isMissing = mark.status === 'missing';
  if (isPoints(piece)) {
    const of = mark.ownOutOf ?? piece.outOf;
    if (!(of > 0) || (!isMissing && mark.score === null)) return null;
    return { got: isMissing ? 0 : Math.min(mark.score, of * 2), of };
  }
  if (!piece.rubric) {
    if (isMissing) return { got: 0, of: 4 };
    const levels = plainLevels(piece, mark);
    return levels.length ? { got: (percentFor(total(levels) / levels.length, scale) / 100) * 4, of: 4 } : null;
  }
  const every = new Map(piece.rubric.rows.map(({ key }) => [key, { level: 4, sign: 0 }]));
  const rows = rowsScored(piece, isMissing ? every : mark.levels);
  const of = total(rows.map(({ row, times }) => Math.max(...row.points) * times));
  if (!(of > 0)) return null;
  const isUsual = ({ points }) => String(points) === '1,2,3,4';
  const got = rows.map(({ row, mark: m, times }) =>
    isUsual(row) ? times * (percentFor(worth(row, m), scale) / 100) * 4 : times * worth(row, m),
  );
  return { got: isMissing ? 0 : total(got), of };
}

function plainLevels(piece, { levels }) {
  if (piece.competencies.length) return piece.competencies.flatMap(id => levels.get(id)?.value ?? []);
  return levels.size === 1 && levels.has('') ? [levels.get('').value] : [];
}

function coursePercent({ of }, marks) {
  const percent = (work, isEach) => {
    const each = work.flatMap(piece => {
      const points = pointsFor(piece, marks.get(piece), of.scale);
      return points ? [{ value: (points.got / points.of) * 100, times: piece.factor * (isEach ? 1 : points.of) }] : [];
    });
    return averaged(each);
  };
  if (!of.categories.length) return percent([...marks.keys()], false);
  return averaged(
    of.categories.flatMap(({ id, weight, counting }) => {
      const value = percent(
        [...marks.keys()].filter(({ category }) => category === id),
        counting === 'percent',
      );
      return value === null || !weight ? [] : [{ value, times: weight }];
    }),
  );
}

/** The course grade out of 4: each piece's level, its Factor times. Missing is a 0 in a Letter class alone. */
function courseLevel({ of }, marks) {
  const level = work =>
    averaged(
      work.flatMap(piece => {
        const mark = marks.get(piece);
        const isMissing = mark.status === 'missing';
        if (piece.scoring === 'reading' || mark.status === 'excused' || (isMissing && of.style !== 'letter')) return [];
        const own = mark.ownOutOf ?? piece.outOf;
        const levels = plainLevels(piece, mark);
        const value = isMissing
          ? 0
          : isPoints(piece)
            ? mark.score === null || !(own > 0)
              ? null
              : levelAt((mark.score / own) * 100, of.scale)
            : piece.rubric
              ? rubricOf4(piece, mark.levels)
              : levels.length
                ? total(levels) / levels.length
                : null;
        return value === null ? [] : [{ value, times: piece.factor }];
      }),
    );
  if (!of.categories.length) return level([...marks.keys()]);
  return averaged(
    of.categories.flatMap(({ id, weight }) => {
      const value = level([...marks.keys()].filter(({ category }) => category === id));
      return value === null || !weight ? [] : [{ value, times: weight }];
    }),
  );
}

/** What a piece says of a competency. */
function evidenceOf(piece, mark, id, scale) {
  if (mark.status === 'missing' || mark.status === 'excused') return [];
  if (piece.rubric) {
    if (piece.rubric.competencies.includes(id)) {
      const level = rubricOf4(piece, mark.levels);
      return level === null ? [] : [levelAt(level * 25, scale)];
    }
    return piece.rubric.rows
      .filter(row => row.competencies.includes(id))
      .flatMap(row => mark.levels.get(row.key)?.value ?? []);
  }
  if (!piece.competencies.includes(id)) return [];
  if (!isPoints(piece)) return mark.levels.get(id)?.value ?? [];
  const of = mark.ownOutOf ?? piece.outOf;
  return mark.score === null || !(of > 0) ? [] : [levelAt((mark.score / of) * 100, scale)];
}

/** The oldest first, by the class's method. */
function byMethod(list, { method, decay }) {
  if (!list.length) return null;
  const values = list.map(({ value }) => value);
  const sorted = [...values].sort((one, other) => one - other);
  if (method === 'mostRecent') return values[values.length - 1];
  if (method === 'highest') return sorted[sorted.length - 1];
  if (method === 'median') return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  if (method === 'average') return averaged(list);
  // Every score has a share, the newest the most, times its Factor.
  if (method === 'decayingAvg')
    return averaged(
      list.map(({ value, times }, at) => {
        const newer = list.length - 1 - at;
        return { value, times: times * (at ? decay : 1) * (1 - decay) ** newer };
      }),
    );
  const count = whole => total(list.filter(({ value }) => Math.round(value) === whole).map(({ times }) => times));
  const most = Math.max(...[1, 2, 3, 4].map(count));
  return values.filter(value => count(Math.round(value)) === most).pop();
}

function competencyLevel({ of }, marks, id) {
  const zero = new Set(of.categories.filter(({ weight }) => !(weight > 0)).map(each => each.id));
  let list = [...marks]
    .filter(([{ category }]) => !zero.has(category))
    .flatMap(([piece, mark]) =>
      [evidenceOf(piece, mark, id, of.scale)]
        .flat()
        .map(value => ({ value, times: piece.factor, day: mark.day, category: piece.category })),
    )
    .map((each, at) => ({ ...each, at }))
    .sort((one, other) => (one.day === other.day ? one.at - other.at : one.day < other.day ? -1 : 1));
  // Work in no category is left out once any is in one, unless the class weighs the two, and takes none of the last 3 or 5.
  if (!(of.typeWeights.formative > 0) && list.some(({ category }) => category))
    list = list.filter(({ category }) => category);
  if (of.recentLimit && of.method !== 'mostRecent') list = list.slice(-of.recentLimit);
  const inOne = byMethod(
    list.filter(({ category }) => category),
    of,
  );
  const inNone = byMethod(
    list.filter(({ category }) => !category),
    of,
  );
  if (inOne === null || inNone === null) return inOne ?? inNone ?? 0;
  const { summative, formative } = of.typeWeights;
  return formative > 0 ? (inOne * summative + inNone * formative) / (summative + formative) : inOne;
}

/** Every competency's level into one: a folder that counts as one is averaged first, and each course alone if they count equally. */
function overallOf({ of }, levels) {
  const asOne = new Set(of.foldersAsOne ? of.folders.filter(({ isOne }) => isOne).map(({ id }) => id) : []);
  const plain = list => (list.length ? total(list) / list.length : 0);
  const of1 = some => {
    const has = some.filter(({ id }) => levels[id] > 0);
    const alone = has.filter(({ folder }) => !asOne.has(folder)).map(({ id }) => levels[id]);
    const folders = [...asOne].map(id => plain(has.filter(({ folder }) => folder === id).map(each => levels[each.id])));
    return plain([...alone, ...folders.filter(level => level > 0)]);
  };
  const courses = [...new Set(of.competencies.map(({ course }) => course))];
  if (!of.coursesEqual || courses.length < 2) return of1(of.competencies);
  return plain(
    courses.map(id => of1(of.competencies.filter(({ course }) => course === id))).filter(level => level > 0),
  );
}

function letterFor(percent, isOver) {
  if (percent === null) return null;
  if (percent < 50) return isOver ? 'F' : 'IE';
  return percent >= 86 ? 'A' : percent >= 73 ? 'B' : percent >= 67 ? 'C+' : percent >= 60 ? 'C' : 'C-';
}

/** One student's grades by the second grader. `odd`: the class as odd-graded-class.js makes it. */
export function secondGrades(odd, view, student) {
  const { of, kept } = asNew(odd);
  const told = { of: { ...of, scale: scaleRead(odd.scale) } };
  const end = of.terms.at(-1)?.ends;
  const marks = new Map(
    of.work
      .filter(({ isDraft, date }) => !isDraft && (!view.until || date <= view.until))
      .map(piece => [piece, markOf(piece, kept.mark(student, piece.id), view.which, of.today)]),
  );
  const percent = coursePercent(told, marks);
  const step = of.isWholePercent ? 1 : 10;
  const course = percent === null ? null : Math.round(Number((percent * step).toPrecision(12))) / step;
  const workedOut = Object.fromEntries(of.competencies.map(({ id }) => [id, competencyLevel(told, marks, id)]));
  const shown = Object.fromEntries(
    Object.entries(workedOut).map(([id, level]) => {
      const hand = kept.setLevel(student, id);
      return [id, hand && (!view.until || hand.day <= view.until) ? hand.level : level];
    }),
  );
  return {
    ...{ course, letter: letterFor(course, Boolean(end) && (view.until === end || of.today >= end)) },
    ...{ level: courseLevel(told, marks), workedOut, shown, overall: overallOf(told, shown) },
  };
}

/* ── What must hold ── */

const open = told => openGrades(told.of, told.kept, told.view);
const figures = (grades, of, student) => ({
  percent: grades.percentOf(student, grades.work),
  course: grades.course(student).percent,
  overall: grades.overall(student),
  ...Object.fromEntries(of.competencies.map(({ id }) => [id, grades.workedOut(student, id)])),
});
const differs = (one, other) => Object.keys(one).filter(key => !isNear(one[key], other[key]));
const withWork = (told, work) => ({ ...told, of: { ...told.of, work } });
const given = parts => ({ parts, returned: { given: Object.values(parts).filter(({ part }) => part !== 'status') } });
const markAs = (told, make) => ({
  ...told,
  kept: { ...told.kept, mark: (s, id) => make(s, id) || told.kept.mark(s, id) },
});

/** The worst a class can do: extreme Factors, one date for everything, scores on a line, nothing to earn, a long year. */
function worsen(d, odd) {
  const { pieces, marks, settings, set } = odd;
  if (d.chance(30))
    for (let i = 0, more = 5 + d.below(40); i < more; i++) {
      const piece = d.of(pieces.slice(0, 9));
      const id = `more${i}`;
      pieces.push({
        ...piece,
        id,
        date: d.of(['', '2026-09-0' + (2 + d.below(7)), '2026-11-27', '2026-12-1' + d.below(6)]),
      });
      for (const s of STUDENTS) marks[`${s}/${id}`] = marks[`${d.of(STUDENTS)}/${piece.id}`];
    }
  const date = d.of([null, null, '', '2026-11-27', '2027-01-29']);
  const lines = [0, 50, 60, 67, 73, 86, 100, 200].flatMap(line => [line, line - 0.5, line - 0.05, line - 0.01]);
  for (const piece of pieces) {
    piece.factor = d.of([piece.factor, 0.1, 10, (1 + d.below(100)) / 10]);
    if (date !== null) piece.date = date;
    if (piece.scoring !== 'points') continue;
    const outOf = d.of([null, 100, 3, 1000, 0.5, 0]);
    if (outOf === null) continue;
    Object.assign(piece, { outOf, dropped: 0 });
    for (const s of STUDENTS) {
      const mark = marks[`${s}/${piece.id}`];
      const score = {
        part: 'score',
        put: { points: Math.max(0, (d.of(lines) * (outOf || 10)) / 100), outOf: d.of([null, null, 7]) },
      };
      if (mark.parts['score/'])
        marks[`${s}/${piece.id}`] = {
          ...mark,
          parts: { ...mark.parts, 'score/': score },
          returned: { given: [score] },
        };
    }
  }
  for (const id of Object.keys(set)) set[id].day = d.of([set[id].day, '2026-11-27', '2026-11-28']);
  settings.today = d.of([settings.today, '2026-11-27', '2027-01-28', '2027-01-29', '2027-06-30']);
}

/** Any numbers Class Settings takes: cutoffs in order, each step worth more than the one below, weights that make 100. */
export function anyScale(d) {
  const inOrder = (many, most) => {
    const all = new Set();
    while (all.size < many) all.add(d.chance(80) ? 1 + d.below(most) : (1 + d.below(most * 10)) / 10);
    return [...all].sort((one, other) => one - other);
  };
  const [two, three, four] = inOrder(3, 99);
  const keys = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'];
  const counts = inOrder(10, 100);
  const own = keys.map((key, at) => [key, counts[at]]).filter(([key]) => key.length === 1 || d.chance(60));
  return {
    boundaries: [four, three, two, 0].map((min, at) => ({ min, proficiency: 4 - at })),
    percents: Object.fromEntries(own),
  };
}
export function anyWeights(d, many) {
  const cuts = Array.from({ length: many - 1 }, () => d.below(101)).sort((one, other) => one - other);
  return [...cuts, 100].map((cut, at) => cut - (cuts[at - 1] ?? 0));
}

export function broken(d) {
  const odd = oddClass(d);
  if (d.chance(50)) worsen(d, odd);
  if (d.chance(60)) odd.scale = anyScale(d);
  if (odd.settings.categories.length && d.chance(60)) {
    const weights = anyWeights(d, odd.settings.categories.length);
    odd.settings.categories = odd.settings.categories.map((each, at) => ({ ...each, weight: weights[at] }));
  }
  odd.settings.decay = d.of([odd.settings.decay, (2 + d.below(18)) / 20]);
  if (odd.settings.recentLimit === 2) odd.settings.recentLimit = d.of([2, 5]);
  const ends = odd.settings.terms.map(term => term.ends);
  const view = { which: d.of(['all', 'all', 'returned']), until: d.of([null, null, ...ends]) };
  const told = { ...asNew(odd), view };
  const { of } = told;
  const found = [];
  const say = (law, about) => found.push({ law, about, method: of.method, limit: of.recentLimit });
  const grades = open(told);
  const extra = {
    id: 'extra',
    date: '2026-10-20',
    isDraft: false,
    dropped: 0,
    factor: 3,
    rubric: null,
    scoring: 'points',
    outOf: 10,
  };
  const ids = of.competencies.map(({ id }) => id);
  const added = piece => ({ ...extra, category: of.categories[0]?.id ?? null, competencies: ids, ...piece });
  const zeroOnIt = given({ 'score/': { part: 'score', put: { points: 0, outOf: null } } });
  const blank = { parts: {}, returned: {} };
  const excused = given({ ...zeroOnIt.parts, 'status/': { part: 'status', put: 'excused' } });

  for (const student of STUDENTS) {
    const now = figures(grades, of, student);
    const same = (law, other) => differs(now, figures(open(other), of, student)).forEach(key => say(law, key));

    // 1. The second grader agrees.
    const second = secondGrades(odd, view, student);
    const mine = grades.course(student);
    const says = { course: mine.percent, level: mine.level, overall: now.overall };
    for (const key of ['course', 'level', 'overall'])
      if (!isNear(says[key], second[key])) say(`second grader: ${key}`, `${says[key]} and ${second[key]}`);
    if (mine.letter !== second.letter) say('second grader: letter', `${mine.letter} and ${second.letter}`);
    for (const id of ids)
      if (!isNear(now[id], second.workedOut[id]))
        say('second grader: competency', `${now[id]} and ${second.workedOut[id]}`);

    // 2. Nothing goes off its scale.
    for (const id of ids)
      if (now[id] !== 0 && !(now[id] >= 1 - 1e-9 && now[id] <= 4 + 1e-9) && !of.work.some(({ rubric }) => rubric))
        say('level off the scale', now[id]);
    if (now.course !== null && !(now.course >= 0 && now.course <= 200)) say('percent off the scale', now.course);

    // 3. The same Factor times more on everything changes nothing.
    same(
      'every Factor doubled',
      withWork(
        told,
        of.work.map(piece => ({ ...piece, factor: piece.factor * 2 })),
      ),
    );

    // 4. Work that counts for nothing changes nothing.
    same(
      'a Draft added',
      markAs(withWork(told, [...of.work, added({ isDraft: true })]), (_, id) => id === 'extra' && zeroOnIt),
    );
    same(
      'ungraded work added',
      markAs(withWork(told, [...of.work, added({})]), (_, id) => id === 'extra' && blank),
    );
    same(
      'Excused work added',
      markAs(withWork(told, [...of.work, added({})]), (_, id) => id === 'extra' && excused),
    );
    if (of.categories.length) {
      const other = {
        ...told,
        of: {
          ...of,
          categories: [...of.categories, { id: 'none', weight: 0, counting: 'points' }],
          work: [...of.work, added({ category: 'none' })],
        },
      };
      const then = figures(open(markAs(other, (_, id) => id === 'extra' && zeroOnIt)), of, student);
      differs({ ...now, percent: 0 }, { ...then, percent: 0 }).forEach(key => say('0% category work added', key));
    }

    // 4b. A setting moves what it is for, and nothing else.
    const withSetting = settings => figures(open({ ...told, of: { ...of, ...settings } }), of, student);
    const keeps = (law, settings, keys) => {
      const then = withSetting(settings);
      for (const key of keys) if (!isNear(now[key], then[key])) say(law, key);
    };
    const levelKeys = [...ids, 'overall'];
    const other = scaleRead(anyScale(d));
    keeps('Counts As moved a level', { scale: { ...of.scale, percents: other.percents } }, levelKeys);
    keeps('a cutoff moved the course percent', { scale: { ...of.scale, starts: other.starts } }, ['course', 'percent']);
    keeps('the style moved a figure', { style: d.of(['proficiency', 'letter', 'both']) }, [...levelKeys, 'course']);
    keeps('rounding moved a level', { isWholePercent: !of.isWholePercent }, levelKeys);
    const method = d.of(['average', 'mostRecent', 'highest', 'median', 'mode', 'decayingAvg']);
    keeps('the method moved the course percent', { method, decay: 0.3, recentLimit: 3 }, ['course', 'percent']);
    keeps('folders or courses moved a competency', { foldersAsOne: !of.foldersAsOne, coursesEqual: !of.coursesEqual }, [
      ...ids,
      'course',
    ]);
    const weights = anyWeights(d, of.categories.length || 1);
    if (of.categories.every((each, at) => each.weight > 0 === weights[at] > 0))
      keeps(
        'category weights moved a level',
        { categories: of.categories.map((each, at) => ({ ...each, weight: weights[at] })) },
        levelKeys,
      );
    if (['mostRecent', 'highest', 'median'].includes(of.method))
      keeps(
        'a Factor moved a level that takes none',
        { work: of.work.map(piece => ({ ...piece, factor: (1 + d.below(100)) / 10 })) },
        levelKeys,
      );

    // 4c. Work in no category, where there is some in one, may as well not be there.
    if (!(of.typeWeights.formative > 0)) {
      const without = open(
        withWork(
          told,
          of.work.filter(({ category }) => category),
        ),
      );
      for (const id of ids)
        if (without.workedOut(student, id) && !isNear(without.workedOut(student, id), now[id]))
          say('left-out work moved a level', id);
    }

    // 5. A Factor of 2 is the piece twice, where the level is an average.
    if (of.method === 'average' && !of.recentLimit && of.work.length) {
      const piece = d.of(of.work);
      const at = of.work.indexOf(piece);
      const twice = [...of.work.slice(0, at + 1), { ...piece, id: 'twin' }, ...of.work.slice(at + 1)];
      const heavy = of.work.map(each => (each === piece ? { ...each, factor: each.factor * 2 } : each));
      const one = figures(open(withWork(told, heavy)), of, student);
      const two = figures(
        open(markAs(withWork(told, twice), (s, id) => id === 'twin' && told.kept.mark(s, piece.id))),
        of,
        student,
      );
      differs(one, two).forEach(key => say('Factor 2 is the piece twice', key));
    }

    // 6. A better score never lowers a grade. (Mode can: a 2 raised to 3 may break a tie.)
    const scored = of.work.filter(
      piece =>
        piece.scoring === 'points' && told.kept.mark(student, piece.id).parts['score/']?.put.points !== undefined,
    );
    if (scored.length && of.method !== 'mode' && view.which === 'all') {
      const piece = d.of(scored);
      const had = told.kept.mark(student, piece.id);
      const { put } = had.parts['score/'];
      const better = {
        ...had,
        parts: { ...had.parts, 'score/': { part: 'score', put: { ...put, points: put.points + 3 } } },
      };
      const then = figures(open(markAs(told, (s, id) => s === student && id === piece.id && better)), of, student);
      for (const key of Object.keys(now))
        if (now[key] !== null && then[key] < now[key] - 1e-9) say('a better score lowered a grade', key);
    }

    // 7. More Factor on a piece moves a level toward that piece's own, wherever Factor counts.
    if (['average', 'decayingAvg'].includes(of.method) && !(of.typeWeights.formative > 0) && of.work.length) {
      const piece = d.of(of.work);
      const heavy = open(
        withWork(
          told,
          of.work.map(each => (each === piece ? { ...each, factor: each.factor * 5 } : each)),
        ),
      );
      for (const id of ids) {
        const own = grades.countedEvidence(student, id).filter(each => each.piece === piece);
        const then = heavy.workedOut(student, id);
        const isIn =
          own.length === 1 &&
          !of.recentLimit &&
          (piece.category || !grades.countedEvidence(student, id).some(each => each.piece.category));
        if (!isIn) continue;
        const [far, near] = [now[id] - own[0].value, then - own[0].value].map(Math.abs);
        const isFaded = of.method === 'decayingAvg' && grades.countedEvidence(student, id).length > 6;
        if (far > 1e-3 && !(near < far - (isFaded ? -1e-9 : 1e-12)))
          say('more Factor moved nothing', `${id}: ${now[id]} to ${then}`);
      }
    }
  }
  return found;
}
