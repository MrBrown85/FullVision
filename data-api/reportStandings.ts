// Where a student's competencies stood before the report, what changed, and the work each rests on. Read inside a report's
// own grades and day (reportCard.ts): nothing here may be kept, or asked for from a screen. Every figure, average and word
// is shared/calc.ts's.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Fields } from './check.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { toAssessmentId, toCompetencyId } from './ids.ts';
import './layer.ts';
import {
  _assessmentDate,
  anyLevelWord,
  assessmentCellValue,
  assessmentInTermWindow,
  averageLevels,
  biggestLevelChange,
  competencyMarksByAssessment,
  countsTowardGrades,
  courseGradeMode,
  coursePercentChange,
  formatLevelAs,
  formatPointsPercent,
  getAssessmentGroupPercentage,
  getCourseLetterData,
  getOverallProficiency,
  getSectionProficiency,
  getTagScores,
  levelFigure,
  levelToPercent,
  levelWord,
  nearestScoreLevelName,
  previousReportTerm,
  readAsOfTerm,
  reportName,
  rollUpSectionLevels,
  samePieceDateOrder,
  startAndNow,
  studentGradeText,
  studentLevelChange,
  studentLevelText,
} from '../shared/calc.ts';
import { isPointsScored } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getGroupedSections, getSections } from '../shared/data-learning-map.ts';
import { parseLocalDate } from '../shared/data-utilities.ts';

/** What was said before this report, as the class prints a level. */
export interface Earlier {
  /** "Developing", "Developing · 62%" or "62%". '' for none. */
  readonly before: string;
  /** `before` as its word alone. A Letter class prints it only with its Proficiency Word on. */
  readonly beforeWord: string;
  /** "↑ Up", "↓ Down", "Same", "+5%", or "—" with nothing to compare. */
  readonly change: string;
}

/** Progress in One Area measures from the last report, or, for a competency it had no level for, the start of the term. */
interface AreaEarlier {
  readonly title: string;
  readonly before: string;
  readonly change: string;
  readonly isSinceReport: boolean;
}

/** A competency's own mark on one piece: where its standards disagree on the piece, the highest of theirs. */
interface CompetencyMark {
  readonly id: AssessmentId;
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
  /** "Proficient": a Letter class's Proficiency Word. '' in any other. */
  readonly word: string;
}

/** The competency a report follows when the teacher has picked none. */
export interface ReportFocus {
  readonly id: CompetencyId;
  /** It changed most. When none changed it is only the lowest now. */
  readonly isBiggestChange: boolean;
}

/** What a competency has that a folder hasn't. */
export interface CompetencyWork {
  /** The work it rests on, oldest first. */
  readonly marks: readonly CompetencyMark[];
  /** Those with a mark, the best first, and of two alike the newest. */
  readonly bestFirst: readonly AssessmentId[];
  readonly area: AreaEarlier;
}

interface CompetencyBefore extends Earlier, CompetencyWork {}

export interface Standings {
  /** "Report 1", or "Start of Term" on the year's first report. */
  readonly beforeTitle: string;
  readonly of: (section: Fields) => CompetencyBefore;
  /** A folder's competencies together. */
  readonly together: (sections: readonly Fields[], now: number) => Earlier;
  readonly overall: Earlier;
  /** Null when no competency has a level. */
  readonly focus: ReportFocus | null;
}

const START_OF_TERM = 'Start of Term';
const NOTHING_TO_COMPARE = '—';

const DAY = 86_400_000;
const idIn = (row: unknown): string => textOf(fieldsOf(row)['id']);
const tagsOf = (section: Fields): readonly string[] => listOf(section['tags']).map(idIn);

/** Points and Complete work's own percent, not the one its level counts as. Null for any other. */
const percentOf = (classId: ClassId, studentId: StudentId, piece: Fields): number | null =>
  isPointsScored(piece) ? numberOf(fieldsOf(getAssessmentGroupPercentage(classId, studentId, [piece]))['pct']) : null;

function ownPercent(classId: ClassId, studentId: StudentId, piece: Fields): string {
  const percent = percentOf(classId, studentId, piece);
  return percent === null ? '' : formatPointsPercent(percent, 100);
}

type Pieces = ReadonlyMap<string, Fields>;

/** The scores a competency has on work this class can name, by their piece. */
const scoresIn = (entries: unknown, pieces: Pieces) =>
  listOf(entries)
    .map(fieldsOf)
    .flatMap(entry => {
      const [id, score] = [textOf(entry['assessmentId']), numberOf(entry['score']) ?? 0];
      const piece = pieces.get(id);
      return piece && score > 0 ? [{ id, score, piece, day: textOf(_assessmentDate(piece)) }] : [];
    });

type Dated = Pick<ReturnType<typeof scoresIn>[number], 'id' | 'day'>;
const oldestFirst = (classId: ClassId) => (a: Dated, b: Dated) =>
  a.day.localeCompare(b.day) || samePieceDateOrder(classId, a.id, b.id);

const categoryIn = (piece: Fields) => ({
  categoryId: textOf(piece['categoryId']),
  category_id: textOf(piece['category_id']),
});

/** The level a term's work starts from: its first weeks together, or with too little work its first piece. Work in a 0%
 * category is left out, as it is from Now. 0 for none. */
function startOf(classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces): number {
  const scores = tagsOf(section)
    .flatMap(tag => scoresIn(getTagScores(classId, studentId, tag), pieces))
    .filter(({ piece }) => assessmentInTermWindow(classId, piece) && countsTowardGrades(classId, categoryIn(piece)))
    .sort(oldestFirst(classId));
  const points = scores
    .filter(({ day }) => day)
    .map(({ day, score }) => ({ t: Math.round(parseLocalDate(day).getTime() / DAY), v: score }));
  const start = startAndNow(points);
  return start ? start.start : (averageLevels(scores.filter(({ id }) => id === scores[0]?.id)) ?? 0);
}

/** The competency's mark on each piece this class can name. */
const marked = (classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces) =>
  scoresIn(
    Object.entries(competencyMarksByAssessment(classId, studentId, tagsOf(section))).map(([assessmentId, score]) => ({
      assessmentId,
      score,
    })),
    pieces,
  ).sort(oldestFirst(classId));

function marksOf(classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces): readonly CompetencyMark[] {
  const style = courseGradeMode(classId);
  const isLetter = style === 'letter';
  return marked(classId, studentId, section, pieces).map(({ id, score, piece }) => ({
    id: toAssessmentId(id),
    score: isLetter ? levelFigure(score) : textOf(nearestScoreLevelName(score)),
    outOf: isLetter ? '4' : '',
    percent:
      style === 'proficiency'
        ? ''
        : ownPercent(classId, studentId, piece) || textOf(formatLevelAs(classId, score, 'percent')),
    word: isLetter ? textOf(anyLevelWord(score)) : '',
  }));
}

/** Its pieces by the mark each has on the competency. */
function bestOf(classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces): readonly AssessmentId[] {
  const hasPercent = courseGradeMode(classId) !== 'proficiency';
  return marked(classId, studentId, section, pieces)
    .map(each => ({
      ...each,
      percent: percentOf(classId, studentId, each.piece) ?? levelToPercent(classId, each.score),
    }))
    .sort((a, b) => (hasPercent ? b.percent - a.percent : 0) || b.score - a.score || oldestFirst(classId)(b, a))
    .map(({ id }) => toAssessmentId(id));
}

/** A level as its word alone, in any class. '' with none. */
export const wordOf = (classId: ClassId, level: number): string =>
  textOf(courseGradeMode(classId) === 'letter' ? anyLevelWord(level) : levelWord(classId, level));

const earlierOf = (classId: ClassId, before: number, now: number): Earlier => ({
  before: textOf(studentLevelText(classId, before, '')),
  beforeWord: wordOf(classId, before),
  change: textOf(studentLevelChange(classId, before, now)),
});

/** The course percent as that report tells it. Null for none, and where the report holds it back with IE or No Letter Grade:
 * a change beside it would give it away. */
function percentTold(classId: ClassId, studentId: StudentId, report: number): number | null {
  const told = textOf(studentGradeText(classId, studentId, `term-${report}`).text);
  const isHeldBack = told !== textOf(studentGradeText(classId, studentId).text);
  return isHeldBack ? null : numberOf(fieldsOf(getCourseLetterData(classId, studentId))['R']);
}

/** Each competency's level at the end of the report before this one. Null when there was none, or the student had none. */
function lastReport(classId: ClassId, studentId: StudentId, sections: readonly Fields[]) {
  const term = previousReportTerm(classId);
  if (!term) return null;
  const at = readAsOfTerm(classId, term.ordinal, () => ({
    levels: new Map(
      sections.map(({ id }) => [textOf(id), getSectionProficiency(classId, studentId, textOf(id))] as const),
    ),
    // With the report's own IE or No Letter Grade: a grade held back there is not told here.
    course: textOf(studentGradeText(classId, studentId, `term-${term.ordinal}`).text),
    percent: percentTold(classId, studentId, term.ordinal),
    level: getOverallProficiency(classId, studentId),
  }));
  return [...at.levels.values()].some(level => level > 0) ? { ...at, name: reportName(term) } : null;
}
type LastReport = ReturnType<typeof lastReport>;

function areaOf(classId: ClassId, last: LastReport, before: number, start: number, now: number): AreaEarlier {
  const isSinceReport = last !== null && before > 0;
  const from = isSinceReport ? before : start;
  return {
    title: isSinceReport ? last.name : START_OF_TERM,
    before: textOf(studentLevelText(classId, from)),
    change: textOf(studentLevelChange(classId, from, now)),
    isSinceReport,
  };
}

/** Asked in the order the report lists them, so of two alike the first is the one. `fromOf`: the level its change is
 * measured from, as Progress in One Area prints it. */
function focusOf(classId: ClassId, studentId: StudentId, fromOf: (id: string) => number): ReportFocus | null {
  const { groups, ungrouped } = fieldsOf(getGroupedSections(classId));
  const inOrder = [...listOf(groups).flatMap(row => listOf(fieldsOf(row)['sections'])), ...listOf(ungrouped)];
  const rows = inOrder
    .map(idIn)
    .map(id => ({ id, before: fromOf(id), now: getSectionProficiency(classId, studentId, id) }))
    .filter(({ now }) => now > 0);
  const found = biggestLevelChange(rows);
  return found && { id: toCompetencyId(found.row.id), isBiggestChange: found.moved };
}

/** `beforeOf`: a competency's earlier level. */
function overallOf(
  classId: ClassId,
  studentId: StudentId,
  report: number,
  last: LastReport,
  beforeOf: (id: string) => number,
) {
  const now = getOverallProficiency(classId, studentId);
  if (courseGradeMode(classId) === 'proficiency')
    return earlierOf(
      classId,
      rollUpSectionLevels(classId, section => beforeOf(idIn(section))),
      now,
    );
  const before = last?.course ?? '';
  const isBoth = courseGradeMode(classId) === 'both';
  const change = (at: NonNullable<LastReport>) =>
    isBoth
      ? textOf(studentLevelChange(classId, at.level, now))
      : coursePercentChange(at.percent, percentTold(classId, studentId, report));
  return { before, beforeWord: before, change: last ? change(last) : NOTHING_TO_COMPARE };
}

export function standingsOf(classId: ClassId, studentId: StudentId, report: number): Standings {
  const pieces: Pieces = new Map(
    listOf(getAssignedAssessments(classId))
      .map(fieldsOf)
      .map(piece => [textOf(piece['id']), piece] as const),
  );
  const sections = listOf(getSections(classId)).map(fieldsOf);
  const last = lastReport(classId, studentId, sections);
  const levels = new Map(
    sections.map(section => {
      const id = textOf(section['id']);
      const start = startOf(classId, studentId, section, pieces);
      return [id, { start, before: last ? (last.levels.get(id) ?? 0) : start }] as const;
    }),
  );
  const beforeOf = (id: string) => levels.get(id)?.before ?? 0;
  return {
    beforeTitle: last?.name ?? START_OF_TERM,
    of: section => {
      const id = textOf(section['id']);
      const { start, before } = levels.get(id) ?? { start: 0, before: 0 };
      const now = getSectionProficiency(classId, studentId, id);
      return {
        ...earlierOf(classId, before, now),
        marks: marksOf(classId, studentId, section, pieces),
        bestFirst: bestOf(classId, studentId, section, pieces),
        area: areaOf(classId, last, before, start, now),
      };
    },
    // The plain mean, as the folder's level now is: how its courses count is for the overall alone.
    together: (within, now) => {
      const levels = within.map(({ id }) => ({ score: beforeOf(textOf(id)) })).filter(({ score }) => score > 0);
      return earlierOf(classId, averageLevels(levels) ?? 0, now);
    },
    focus: focusOf(classId, studentId, id => {
      const { start = 0, before = 0 } = levels.get(id) ?? {};
      return last && before > 0 ? before : start;
    }),
    overall: overallOf(classId, studentId, report, last, beforeOf),
  };
}

/** The student's work that has a level, the best first or the lowest first: by the percent printed, or in a Proficiency
 * class by level, and of two alike the newest. The order says nothing of the figures behind it. */
export function rankedWork(classId: ClassId, studentId: StudentId, work: readonly Fields[], first: 'best' | 'lowest') {
  const hasPercent = courseGradeMode(classId) !== 'proficiency';
  const ranked = work.flatMap(piece => {
    const cell = fieldsOf(assessmentCellValue(classId, studentId, piece));
    const level = Number(cell['kind'] === 'points' ? cell['level'] : cell['kind'] === 'level' ? cell['value'] : 0);
    if (!(level > 0)) return [];
    const own = percentOf(classId, studentId, piece) ?? numberOf(cell['kind'] === 'level' ? cell['percent'] : null);
    const percent = own ?? levelToPercent(classId, level);
    return [{ id: textOf(piece['id']), day: textOf(_assessmentDate(piece)), level, percent }];
  });
  return ranked
    .sort((x, y) => {
      const [a, b] = first === 'best' ? [y, x] : [x, y];
      const byPercent = a.percent - b.percent;
      return (
        (hasPercent ? byPercent : 0) ||
        a.level - b.level ||
        byPercent ||
        y.day.localeCompare(x.day) ||
        samePieceDateOrder(classId, y.id, x.id)
      );
    })
    .map(({ id }) => toAssessmentId(id));
}
