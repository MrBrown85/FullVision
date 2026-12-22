// @ts-check
/* student-card.ts: one student's missing work and where it leads, and what the card on their name says of them.
   Three screens ask it: the student page (Overview and Grades), the Gradebook's card on a name
   (teacher/student-outlook.ts) and the new FullVision's (data-api/card.ts), so they never disagree.

   Every grade here comes from calc.ts. The grade "if handed in" is the same calculation with this student's Missing work
   left out (withMissingLeftOut), so it carries the category weights. It is worked out only for a class with a % (Missing
   lowers nothing else), and only when at least a third of the work is assessed: a guess from two scores misleads. */
import {
  _scopedAssessments,
  assessmentCellValue,
  assessmentGroupGrade,
  countsTowardGrades,
  courseGradeMode,
  courseShowsLetterGrades,
  getActiveTerm,
  getCourseLetterData,
  getOverallProficiency,
  gradeOverYear,
  levelWord,
  monthAgoDate,
  studentGradeBadges,
  studentGradeSummary,
  viewedReportTerm,
  wholePercent,
  withMissingLeftOut,
} from './calc.ts';
import { categoryCalcMode, getCategories } from './data-categories.ts';
import { formatShortDate } from './data-utilities.ts';

const THIN = 1 / 3;
/** Lines of missing work on the card. */
const MOST = 5;

const dueOf = (a: CalcAssessment): string => a.dueDate || a.date || '';

type CourseLetter = NonNullable<ReturnType<typeof getCourseLetterData>>;

/** What handing in each missing piece adds, in whole points of the course %, and what the grade is with them all in.
    `now` is the grade as it stands. */
function ifHandedIn(cid: string, sid: string, now: CourseLetter, missing: CalcAssessment[]) {
  const none = { proj: null, gains: {} as Record<string, number> };
  if (now.R == null) return none;
  const { R } = now;
  const without = (aids: string[] | null) => withMissingLeftOut(sid, aids, () => getCourseLetterData(cid, sid));
  const all = without(null);
  if (all?.R == null || all.R <= R) return none;
  const gains: Record<string, number> = {};
  for (const { id } of missing) {
    const one = without([id]);
    gains[id] = one?.R == null ? 0 : Math.max(0, Math.round(one.R - R));
  }
  return { proj: { lg: all, cost: Math.round(all.R - R) }, gains };
}

/** `assessments` is the work in view (the year so far, or as of the term in view); `cells`, when the caller has them, is
    { assessmentId: its assessmentCellValue }. Gives `lg`, the course letter and % now (null in a Proficiency class);
    `proj`, the same with every Missing piece in, or null; `gains`, the % one piece adds; and `missing` with the pieces
    that add most first, then the oldest. */
export function studentOutlook(
  cid: string,
  sid: string,
  assessments: CalcAssessment[] | null | undefined,
  cells?: Record<string, ReturnType<typeof assessmentCellValue>>,
) {
  const statuses = getAssignmentStatuses(cid) || {};
  const statusOf = (a: CalcAssessment): string => statuses[sid + ':' + a.id] || '';
  const counted = (assessments || []).filter(a => countsTowardGrades(cid, a));
  const assigned = counted.filter(a => statusOf(a) !== 'EXC');
  const missing = counted.filter(a => statusOf(a) === 'NS');
  const marked = assigned.filter(a => {
    if (statusOf(a) === 'NS') return false;
    const kind = (cells ? cells[a.id] : assessmentCellValue(cid, sid, a))?.kind;
    return kind === 'points' || kind === 'level' || kind === 'complete';
  });
  const thin = missing.length > 0 && assigned.length > 0 && marked.length / assigned.length < THIN;
  const lg = courseShowsLetterGrades(COURSES[cid]) ? getCourseLetterData(cid, sid) : null;
  const { proj, gains } =
    lg && missing.length && !thin
      ? ifHandedIn(cid, sid, lg, missing)
      : { proj: null, gains: {} as Record<string, number> };
  missing.sort((x, y) => (gains[y.id] || 0) - (gains[x.id] || 0) || dueOf(x).localeCompare(dueOf(y)));
  return {
    assigned,
    missing,
    marked,
    handedIn: assigned.length - missing.length,
    thin,
    lg,
    proj,
    gains,
    statusOf,
    dueOf,
  };
}

type Outlook = ReturnType<typeof studentOutlook>;

/** The grade on each day work counted, to the last day in view: today, or the end of the term in view when that has
    passed. `then` is the grade a month before it. */
function gradeHistory(cid: string, sid: string, { assigned, marked, statusOf }: Outlook) {
  const today = courseToday(cid);
  const term = getActiveTerm(cid);
  const end = term && term.endsOn && term.endsOn < today ? term.endsOn : today;
  const isMarked = new Set(marked.map(({ id }) => id));
  const days = assigned
    .filter(a => isMarked.has(a.id) || statusOf(a) === 'NS')
    .map(a => String(a.date || '').slice(0, 10))
    .filter(day => day && day <= end);
  const since = monthAgoDate(end);
  const all = [...new Set([...days, ...(since ? [since] : []), end])].sort();
  const points = gradeOverYear(cid, sid, all).filter(({ value }) => value != null);
  return { points, since, then: points.find(({ day }) => day === since), last: points.at(-1) };
}

type History = ReturnType<typeof gradeHistory>;

/** "5% Since Oct 26": the course % in a class with one, else the level's word when it has changed. Null when the grade
    shows the same as a month ago, or there was none then. */
function moveOf(cid: string, { then, last, since }: History) {
  if (!then || !last || then === last) return null;
  const text = (moved: string) => moved + ' Since ' + formatShortDate(since);
  if (courseGradeMode(cid) === 'proficiency') {
    if (!then.word || then.word === last.word) return null;
    return { isUp: last.level > then.level, text: text('From ' + then.word) };
  }
  const [was, now] = [Number(then.value), Number(last.value)];
  const points = wholePercent(Math.abs(now - was));
  return points ? { isUp: now > was, text: text(points + '%') } : null;
}

const dayNumber = (day: unknown): number => {
  const [year = 0, month = 1, date = 1] = String(day).split('-').map(Number);
  return Date.UTC(year, month - 1, date) / 864e5;
};

/** The grade since the first work, by its days: how far across and how far up each point is, from 0 to 1. None with
    fewer than three. The scale spans at least 20 points (one level in a Proficiency class), so a steady grade is flat. */
function lineOf(cid: string, { points }: History) {
  if (points.length < 3) return [];
  const days = points.map(({ day }) => dayNumber(day));
  const values = points.map(({ value }) => Number(value));
  const [first = 0, last = 0] = [days[0], days.at(-1)];
  const least = courseGradeMode(cid) === 'proficiency' ? 1 : 20;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(high - low, least);
  const foot = high - low < least ? (high + low) / 2 - least / 2 : low;
  return points.map((_, i) => ({
    across: ((days[i] ?? 0) - first) / (last - first || 1),
    up: ((values[i] ?? 0) - foot) / span,
  }));
}

/** A category that counts toward the grade. */
interface CardCategory {
  name: string;
  /** Its share of the grade, in percent. */
  weight: number;
  /** Its grade: '' and level 0 when nothing in it is graded. */
  text: string;
  level: number;
  /** How much of its bar the grade fills, in percent. */
  fill: number;
}

function categoriesOf(cid: string, sid: string, assessments: CalcAssessment[]): CardCategory[] {
  return (getCategories(cid) || [])
    .filter((category: FvCategory) => Number(category.weight || 0) > 0)
    .map((category: FvCategory) => {
      const inIt = assessments.filter(a => (a.categoryId || a.category_id || null) === category.id);
      const grade = assessmentGroupGrade(cid, sid, inIt, categoryCalcMode(category));
      const fill = grade?.pct ?? (grade?.prof == null ? 0 : (grade.prof / 4) * 100);
      return {
        name: category.name,
        weight: Number(category.weight),
        text: grade ? grade.text : '',
        level: grade ? grade.level : 0,
        fill: Math.max(0, Math.min(100, fill)),
      };
    });
}

/** The missing work, five lines at most (four and "N More" past that), and the grade as the class prints it with all of
    it in. Each piece has the date its column shows: a due date is often the end of the term. */
function missingOf(cid: string, sid: string, { missing, proj, gains }: Outlook) {
  const shown = missing.length > MOST ? missing.slice(0, MOST - 1) : missing;
  const badge = proj ? withMissingLeftOut(sid, null, () => studentGradeBadges(cid, sid).letter) : null;
  return {
    pieces: shown.map(a => ({
      title: a.title || 'Assessment',
      day: formatShortDate(a.date || a.dueDate),
      gain: proj ? gains[a.id] || 0 : null,
    })),
    more: missing.length - shown.length,
    withAll: badge && {
      name: missing.length === 1 ? 'With It Handed In' : `With All ${missing.length} Handed In`,
      text: badge.text,
      level: badge.level,
    },
  };
}

/** The card on a student's name: the grade as the class shows it, how it has moved in a month, a line of it over the
    year, the categories, then the missing work. */
export function studentCard(cid: string, sid: string) {
  const assessments = _scopedAssessments(cid);
  const { text, level } = studentGradeSummary(cid, sid, viewedReportTerm(cid));
  const outlook = studentOutlook(cid, sid, assessments);
  const history = gradeHistory(cid, sid, outlook);
  return {
    grade: { text, level, word: text ? levelWord(cid, getOverallProficiency(cid, sid)) : '' },
    move: moveOf(cid, history),
    line: lineOf(cid, history),
    categories: categoriesOf(cid, sid, assessments),
    missing: missingOf(cid, sid, outlook),
  };
}
