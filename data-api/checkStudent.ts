// Check With a Student: one student's grade laid out, as the class is or as it would be under a scale not saved. It is the
// year so far, whatever term is on screen. shared/calc.ts works out every figure.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { asIf } from './gradeMoves.ts';
import { readGradingSetup } from './gradingSetup.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import {
  _scopedAssessments,
  formatCoursePercent,
  formatLevel,
  formatLevelAs,
  getAssessmentGroupPercentage,
  getCountedTagScores,
  getCourseLetterData,
  getSectionProficiency,
  readAsOfTerm,
  studentGradeSummary,
} from '../shared/calc.ts';
import { formatScoreLevel } from '../shared/constants.ts';
import { categoryCalcMode, getAssessmentCategoryId } from '../shared/data-categories.ts';
import { getLearningMap } from '../shared/data-learning-map.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import type { Scale } from './percentSetup.ts';
import { readPercentSetup, storedScale } from './percentSetup.ts';
import { readStudents } from './students.ts';

interface CheckedCompetency {
  readonly key: string;
  readonly code: string;
  /** Each that counts, the oldest first: "3+". */
  readonly scores: readonly string[];
  readonly level: string;
}
interface CheckedCategory {
  readonly key: string;
  readonly name: string;
  /** '' with nothing marked in it. */
  readonly earned: string;
  readonly weight: number;
}
export interface CheckedStudent {
  /** "B 82%". '' for none. */
  readonly overall: string;
  readonly competencies: readonly CheckedCompetency[];
  readonly categories: readonly CheckedCategory[];
  /** "B 82%", or '' for none. */
  readonly course: string;
}

/** The scale in place of the class's own. Null for the class as it is. */
function under<T>(classId: ClassId, scale: Scale | null, read: () => T): T {
  const now = () => readAsOfTerm(classId, null, read);
  return scale ? asIf(classId, { settings: { gradingScale: storedScale(classId, scale) } }, now) : now();
}

function scoreText(classId: ClassId, { score, level, mod }: Fields): string {
  const whole = numberOf(level);
  if (whole !== null) return textOf(formatScoreLevel(whole, mod));
  const value = numberOf(score) ?? 0;
  return Number.isInteger(value) ? String(value) : textOf(formatLevelAs(classId, value, 'proficiency'));
}

/** What a competency is known by in a small space. */
function codeOf({ code, id, shortName }: Fields): string {
  return textOf(code) || (_isUuid(id) ? '' : textOf(id)) || textOf(shortName);
}

function competenciesOf(classId: ClassId, studentId: StudentId): readonly CheckedCompetency[] {
  const sections = listOf(fieldsOf(getLearningMap(classId))['sections']).map(fieldsOf);
  return sections.flatMap(section => {
    const tag = fieldsOf(listOf(section['tags'])[0]);
    const [key, tagId] = [textOf(section['id']), textOf(tag['id'])];
    if (!tagId) return [];
    const scores = listOf(getCountedTagScores(classId, studentId, tagId)).map(fieldsOf);
    const counted = scores.filter(({ score }) => (numberOf(score) ?? 0) > 0);
    counted.sort((one, other) => textOf(one['date']).localeCompare(textOf(other['date'])));
    const level = textOf(formatLevel(classId, getSectionProficiency(classId, studentId, key)));
    return { key, code: codeOf(tag), scores: counted.map(score => scoreText(classId, score)), level };
  });
}

function categoriesOf(classId: ClassId, studentId: StudentId): readonly CheckedCategory[] {
  const work = listOf(_scopedAssessments(classId)).map(fieldsOf);
  return readPercentSetup(classId).categories.map(({ id, name, weight, mode }) => {
    const its = work.filter(piece => getAssessmentCategoryId(piece) === id);
    const earned = getAssessmentGroupPercentage(classId, studentId, its, categoryCalcMode({ calcMode: mode }));
    const percent = numberOf(fieldsOf(earned)['pct']);
    return { key: id, name, earned: percent === null ? '' : formatCoursePercent(classId, percent), weight };
  });
}

/** A letter and a percent as the class shows them. */
function courseOf(classId: ClassId, studentId: StudentId) {
  const { S: letter, R: percent } = fieldsOf(getCourseLetterData(classId, studentId));
  const isSet = numberOf(percent) !== null;
  return { letter: textOf(letter), percent: isSet ? formatCoursePercent(classId, numberOf(percent)) : '' };
}

const overallOf = (classId: ClassId, studentId: StudentId): string =>
  textOf(fieldsOf(studentGradeSummary(classId, studentId))['text']);

export function checkStudent(classId: ClassId, studentId: StudentId, scale: Scale | null): CheckedStudent {
  const hasCourse = readGradingSetup(classId).style !== 'proficiency';
  return under(classId, scale, () => {
    const { letter, percent } = courseOf(classId, studentId);
    return {
      overall: overallOf(classId, studentId),
      competencies: competenciesOf(classId, studentId),
      categories: hasCourse ? categoriesOf(classId, studentId) : [],
      course: hasCourse ? [letter, percent].filter(Boolean).join(' ') : '',
    };
  });
}

/** The student's overall as saved, to say what it was. */
export const readOverallNow = kept((classId: ClassId, studentId: StudentId): string =>
  under(classId, null, () => overallOf(classId, studentId)),
);

export interface LetterChange {
  readonly id: StudentId;
  readonly name: string;
  readonly from: string;
  readonly to: string;
}

/** The students whose letter a scale not saved would change, by last name. None in a Proficiency class. */
export function lettersThatChange(classId: ClassId, scale: Scale): readonly LetterChange[] {
  if (readGradingSetup(classId).style === 'proficiency') return [];
  const students = readStudents(classId, 'lastName');
  const letters = () => students.map(({ id }) => courseOf(classId, id).letter);
  const [was, now] = [under(classId, null, letters), under(classId, scale, letters)];
  return students.flatMap(({ id, firstName, lastName }, at) => {
    const [from, to] = [was[at] ?? '', now[at] ?? ''];
    return from === to ? [] : [{ id, name: `${firstName} ${lastName}`.trim(), from: from || '—', to: to || '—' }];
  });
}
