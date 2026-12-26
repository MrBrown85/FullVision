// The Grade tab's list as plain data (teacher-mobile/tab-grade.ts, List): the pieces shown, what waits on each, the
// filters, and the To Return list.
import { counts, dateOf, holdsGrades, isGraded, lineOf, newestFirst, pieceOf, pieces, roster } from './parts.mjs';
import { shortName, studentOf, takesWork } from './parts.mjs';
import { askingCount } from './teams.mjs';
import { readAssignments, readStudentsHavePage, shortDay } from '../../../../data-api/classAssignments.ts';
import { readListening } from '../../../../data-api/recordings.ts';
import { toCard } from '../../../../features/assignments/model/card.ts';

const DAY = 86400000;
const key = cid => 'gb-grade-filters-' + cid;
const terms = cid => getReportingTerms(cid) || [];

/* ── Filters ── */

function filtersOf(cid) {
  const raw = _safeParseLS(key(cid), null) || {};
  const dates = ['week', '30d', ...terms(cid).map(t => 'term:' + t.ordinal)];
  return {
    category: Array.isArray(raw.category) ? raw.category : [],
    module: Array.isArray(raw.module) ? raw.module : [],
    dateRange: dates.includes(raw.dateRange) ? raw.dateRange : 'all',
    gradedStatus: ['has-ungraded', 'fully-graded'].includes(raw.gradedStatus) ? raw.gradedStatus : 'all',
  };
}

const keep = (cid, f) => _safeLSSet(key(cid), JSON.stringify(f));
const activeCount = f => Object.values(f).filter(v => (Array.isArray(v) ? v.length : v !== 'all')).length;

function passes(cid, f, students, a) {
  if (f.category.length && !f.category.includes(a.categoryId || '__none')) return false;
  if (f.module.length && !f.module.includes(a.moduleId || '__none')) return false;
  if (!inRange(cid, f.dateRange, a)) return false;
  if (f.gradedStatus === 'all') return true;
  const all = students.every(s => isGraded(cid, s.id, a));
  return f.gradedStatus === 'fully-graded' ? all : !all;
}

// A piece with no date is in no range and in no term.
function inRange(cid, range, a) {
  if (range === 'all') return true;
  if (!a.date) return false;
  const day = parseLocalDate(a.date);
  const term = terms(cid).find(t => 'term:' + t.ordinal === range);
  if (term) return day >= parseLocalDate(term.starts_on) && day <= parseLocalDate(term.ends_on);
  return day >= new Date(Date.now() - (range === 'week' ? 7 : 30) * DAY);
}

export function filters(cid) {
  const f = filtersOf(cid);
  const one = (kind, value, title) => ({ kind, value, title, on: f[kind] === value });
  const many = (kind, list, none) =>
    [...list.map(x => [x.id, x.name]), ['__none', none]].map(([value, title]) => ({
      kind,
      value,
      title,
      on: f[kind].includes(value),
    }));
  const categories = getCategories(cid) || [];
  const modules = getModules(cid) || [];
  return [
    {
      title: 'Status',
      choices: [
        one('gradedStatus', 'has-ungraded', 'Needs Grading'),
        one('gradedStatus', 'fully-graded', 'All Graded'),
      ],
    },
    {
      title: 'Date',
      choices: [
        one('dateRange', 'week', 'This Week'),
        one('dateRange', '30d', 'Last 30 Days'),
        ...terms(cid).map(t => one('dateRange', 'term:' + t.ordinal, t.label)),
      ],
    },
    ...(categories.length ? [{ title: 'Category', choices: many('category', categories, 'No Category') }] : []),
    ...(modules.length ? [{ title: 'Module', choices: many('module', modules, 'No Module') }] : []),
  ];
}

/** A choice tapped: taken, or let go of when it was taken. */
export function pickFilter(cid, kind, value) {
  const f = filtersOf(cid);
  if (!Array.isArray(f[kind])) f[kind] = f[kind] === value ? 'all' : value;
  else f[kind] = f[kind].includes(value) ? f[kind].filter(v => v !== value) : [...f[kind], value];
  keep(cid, f);
  return filters(cid);
}

export function clearFilters(cid) {
  _safeLSSet(key(cid), '{}');
  return filters(cid);
}

/* ── The list ── */

const listsWork = cid => GraderWork.workOnInClass(cid) || GraderQuiz.waitingInClass(cid);
const quizWaiting = (cid, a) => (GraderQuiz.work(cid, a.id) ? GraderWork.workCounts(cid, a.id).tograde : 0);

// What is graded, said only where no other count on the row says what is left.
function gradedWords(graded, all, countsWork, left) {
  if (left || !graded) return '';
  if (graded >= all) return 'All Graded';
  return countsWork ? '' : graded + ' of ' + all + ' Graded';
}

// The website's colour for the category at this place in the class's list, as the numbers Swift draws with.
function hexOf(hsl) {
  const [h, s, l] = hsl.match(/[\d.]+/g).map(Number);
  const part = n => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - (s / 100) * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255);
  };
  return part(0) * 65536 + part(8) * 256 + part(4);
}

// The category's own colours; none for No Category's neutral one, which the app draws grey.
const own = css => (/^hsl/.test(css) ? hexOf(css) : null);

/**
 * The Mac's and the website's card for each of the class's assessments (features/assignments/model/card.ts), so the
 * three say the same of a piece, in the same words.
 */
function cardsOf(cid) {
  const today = courseToday(cid);
  const listening = readListening(cid);
  const makes = { today, studentsHavePage: readStudentsHavePage(cid), isOpen: false, lists: null, isOneStudent: false };
  return new Map(
    readAssignments(cid).map(work => [
      work.id,
      {
        due: work.due ? 'Due ' + shortDay(work.due, today) : '',
        ...toCard(work, { ...makes, copies: [], students: null, minutes: listening[work.id] ?? null, asking: 0 }),
      },
    ]),
  );
}

/**
 * The card's chips a phone has room for. Not the Core Competencies, which are codes; and no "No Category" on every row
 * of a class that has none.
 */
function chipsOf(cid, a, card) {
  const tags = (a.tagIds || []).length;
  return card.chips
    .filter(({ look }) => look !== 'core' && (look !== 'category' || showsCategoryBadge(cid, a)))
    .map(({ look, name, fill, words }) => ({
      look,
      name: name === 'Competencies' && tags ? tags + (tags === 1 ? ' Competency' : ' Competencies') : name,
      fill: own(fill),
      text: own(words),
    }));
}

// "Monday, Dec 14", the heading over a day's pieces.
const dayOf = a =>
  a.date ? parseLocalDate(a.date).toLocaleDateString('en-CA', { weekday: 'long' }) + ', ' + dateOf(a) : dateOf(a);

function rowOf(cid, a, students, card) {
  const c = counts(cid, a);
  const quiz = quizWaiting(cid, a);
  const graded = students.filter(s => isGraded(cid, s.id, a)).length;
  const waiting = quiz || (c ? c.tograde : 0);
  const notIn = c ? c.ids.notin.length : 0;
  const asking = askingCount(cid, a.id);
  const said = look => card.counts.find(each => each.look === look)?.name || '';
  return {
    id: a.id,
    title: a.title,
    quiz: quiz > 0,
    waiting,
    asking,
    chips: chipsOf(cid, a, card),
    due: card.due,
    missing: said('missing'),
    toReturn: said('toReturn'),
    notIn: notIn ? notIn + ' Not In' : '',
    graded: gradedWords(graded, students.length, !!c, waiting + notIn + asking),
    day: dayOf(a),
  };
}

/** Work not assigned yet, which only the teacher sees and nothing counts. All has it first, to finish. */
const unassigned = cid =>
  newestFirst(getAssessments(cid).filter(isDraftAssessment)).map(a => ({
    id: a.id,
    title: a.title,
    due: a.dueDate ? 'Due ' + shortDay(a.dueDate, courseToday(cid)) : '',
  }));

const draftsOf = (cid, a) => GraderWork.draftsReturned(cid, a.id, roster(cid, 'lastName'));

function returnRow(cid, a) {
  const waiting = draftsOf(cid, a);
  return {
    id: a.id,
    title: a.title,
    drafts: waiting.length,
    names: GradeState.draftNames(cid, waiting).join(', '),
    date: dateOf(a),
    ask: {
      title: GradeState.returnQuestion(waiting.length),
      message: GradeState.draftsSentence(cid, waiting) + QuizPiece.leftOut(cid, a.id, roster(cid, 'lastName')),
      button: GradeState.returnNGraded(waiting.length),
    },
  };
}

/**
 * The tab as it is now. `mode`: the segment on screen, or null when it opens: All while a filter is kept, else To Grade,
 * or what there is when nothing waits.
 * Recent is a date range of its own, so it lets go of the filter's.
 */
export function list(cid, mode) {
  const f = filtersOf(cid);
  if (mode === 'recent' && f.dateRange !== 'all') {
    f.dateRange = 'all';
    keep(cid, f);
  }
  const returns = holdsGrades(cid)
    ? newestFirst(pieces(cid))
        .filter(a => draftsOf(cid, a).length)
        .map(a => returnRow(cid, a))
    : [];
  const students = getStudents(cid);
  const cards = cardsOf(cid);
  const all = newestFirst(pieces(cid)).map(a => ({ a, row: rowOf(cid, a, students, cards.get(a.id)) }));
  const waiting = all.filter(x => x.row.waiting);
  // A list with nothing in it has no choice on the slider (Colin, Dec 20). Only a class that takes no work has Recent.
  const segments = [
    ...(waiting.length ? [{ value: 'tograde', title: 'To Grade' }] : []),
    ...(returns.length ? [{ value: 'toreturn', title: 'To Return' }] : []),
    ...(listsWork(cid) ? [] : [{ value: 'recent', title: 'Recent' }]),
    { value: 'all', title: 'All' },
  ];
  const has = value => segments.some(s => s.value === value);
  const at = has(mode) ? mode : !mode && activeCount(f) ? 'all' : ['tograde', 'recent', 'all'].find(has);
  // The filter is for looking things up, in All and Recent: To Grade always shows everything that waits.
  const shown =
    at === 'tograde'
      ? waiting
      : all.filter(({ a }) => passes(cid, f, students, a) && (at !== 'recent' || inRange(cid, '30d', a)));
  // Newest first already, so each day's pieces are side by side.
  const days = [];
  for (const { day, ...row } of shown.map(x => x.row)) {
    if (!days.length || days[days.length - 1].title !== day) days.push({ title: day, rows: [] });
    days[days.length - 1].rows.push(row);
  }
  const unmade = unassigned(cid);
  const any = pieces(cid).length + unmade.length > 0;
  return { mode: at, segments, days, returns, drafts: at === 'all' ? unmade : [], filters: activeCount(f), any };
}

/** What a piece's ⋯ offers (openRowMenu), or what a quiz's card says in its place. */
export function menu(cid, aid) {
  const a = pieceOf(cid, aid);
  if (!a) return null;
  const c = counts(cid, a);
  const waiting = c ? c.ids.tograde : [];
  const notIn = c ? c.ids.notin : [];
  return {
    title: a.title,
    line: lineOf(cid, a),
    quiz: quizWaiting(cid, a),
    waiting: c ? c.tograde : 0,
    firstWaiting: waiting.length ? displayNameWithLast(studentOf(cid, waiting[0])) : '',
    notIn: notIn.length,
    notInNames: notIn.map(sid => shortName(studentOf(cid, sid))).join(', '),
    firstNotIn: notIn[0] || null,
    scan: canAddForClass(cid, a),
    wall: takesWork(cid, a),
    everyone: getStudents(cid).length,
  };
}

// Split a Scan is offered where the computer offers Add Work for the Class (teacher/add-work-class.ts, offered).
function canAddForClass(cid, a) {
  if (a.isDraft || isDibelsScored(a)) return false;
  const units = groupGradingUnits(cid, a, roster(cid));
  return !units || units.some(u => !u.linked);
}

/** Return every draft on the piece as it is now, partners with them. */
export function returnAll(cid, aid) {
  const waiting = holdsGrades(cid) ? GraderWork.draftsIn(cid, aid, roster(cid, 'lastName')) : [];
  if (waiting.length) Grader.returnGrades(cid, aid, GradeState.returnTogether(cid, aid, waiting));
  return waiting.length;
}

/** Signed in, the class's quizzes are read for the count, and the screens are told. Demo Mode reads nothing. */
export const loadQuizzes = cid => GraderQuiz.load(cid, () => FullVisionHost.changed('', ''));
