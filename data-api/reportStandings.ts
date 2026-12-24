// Where a student's competencies stood before the report, what changed, and the work each rests on. Read inside a report's
// own grades and day (reportCard.ts): nothing here may be kept, or asked for from a screen. Every figure, average and word
// is shared/calc.ts's.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { Fields } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import {
  _assessmentDate,
  assessmentCellValue,
  assessmentInTermWindow,
  averageLevels,
  countsTowardGrades,
  courseGradeMode,
  formatLevelAs,
  formatPointsPercent,
  getAssessmentGroupPercentage,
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
  tagMarksByAssessment,
} from '../shared/calc.ts';
import { isPointsScored } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { parseLocalDate } from '../shared/data-utilities.ts';

/** What was said before this report, as the class prints a level. */
export interface Earlier {
  /** "Developing", "Developing · 62%" or "62%". '' for none. */
  readonly before: string;
  /** `before` without its percent. '' in a Letter class. */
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

/** A competency's own mark on one piece. All '' when its standards disagree on the piece: which of them stands is worked
 * out outside calc.ts today (teacher/grade-report.ts, _entries), so none is given. */
export interface CompetencyMark {
  readonly id: AssessmentId;
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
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

function marksOf(classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces): readonly CompetencyMark[] {
  const style = courseGradeMode(classId);
  const scores = tagsOf(section)
    .flatMap(tag => scoresIn(tagMarksByAssessment(classId, studentId, tag), pieces))
    .sort(oldestFirst(classId));
  return [...new Set(scores.map(({ id }) => id))].map(id => {
    const all = scores.filter(score => score.id === id);
    const level = all[0]?.score ?? 0;
    if (all.some(({ score }) => score !== level)) return { id: toAssessmentId(id), score: '', outOf: '', percent: '' };
    const isLetter = style === 'letter';
    const percent =
      ownPercent(classId, studentId, pieces.get(id) ?? {}) || textOf(formatLevelAs(classId, level, 'percent'));
    return {
      id: toAssessmentId(id),
      score: isLetter ? levelFigure(level) : textOf(nearestScoreLevelName(level)),
      outOf: isLetter ? '4' : '',
      percent: style === 'proficiency' ? '' : percent,
    };
  });
}

/** Its pieces by the mark each has on the competency. One whose standards disagree has none (CompetencyMark). */
function bestOf(classId: ClassId, studentId: StudentId, section: Fields, pieces: Pieces): readonly AssessmentId[] {
  const hasPercent = courseGradeMode(classId) !== 'proficiency';
  const scores = tagsOf(section).flatMap(tag => scoresIn(tagMarksByAssessment(classId, studentId, tag), pieces));
  const ranked = scores
    .filter(({ id, score }) => scores.every(other => other.id !== id || other.score === score))
    .map(each => ({
      ...each,
      percent: percentOf(classId, studentId, each.piece) ?? levelToPercent(classId, each.score),
    }))
    .sort((a, b) => (hasPercent ? b.percent - a.percent : 0) || b.score - a.score || oldestFirst(classId)(b, a));
  return [...new Set(ranked.map(({ id }) => id))].map(toAssessmentId);
}

const earlierOf = (classId: ClassId, before: number, now: number): Earlier => ({
  before: textOf(studentLevelText(classId, before, '')),
  beforeWord: textOf(levelWord(classId, before)),
  change: textOf(studentLevelChange(classId, before, now)),
});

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

/** `beforeOf`: a competency's earlier level. */
function overallOf(classId: ClassId, studentId: StudentId, last: LastReport, beforeOf: (id: string) => number) {
  const now = getOverallProficiency(classId, studentId);
  if (courseGradeMode(classId) === 'proficiency')
    return earlierOf(
      classId,
      rollUpSectionLevels(classId, section => beforeOf(idIn(section))),
      now,
    );
  const before = last?.course ?? '';
  // A Letter class's change is worked out outside calc.ts today (teacher/report-blocks.ts), so it is not said.
  const isSaid = last !== null && courseGradeMode(classId) === 'both';
  return {
    before,
    beforeWord: before,
    change: isSaid ? textOf(studentLevelChange(classId, last.level, now)) : NOTHING_TO_COMPARE,
  };
}

export function standingsOf(classId: ClassId, studentId: StudentId): Standings {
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
    together: (within, now) => {
      const ids = within.map(({ id }) => textOf(id));
      const levelOf = (id: string) => (ids.includes(id) ? beforeOf(id) : 0);
      return earlierOf(
        classId,
        rollUpSectionLevels(classId, section => levelOf(idIn(section))),
        now,
      );
    },
    overall: overallOf(classId, studentId, last, beforeOf),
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
