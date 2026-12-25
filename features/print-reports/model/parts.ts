// What one student's report says of their grades, part by part: the web page and the Mac app both ask here.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ReportCard, ReportCardState } from '../../../data-api/reportCard.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import type { AssessmentList } from './assessments.ts';
import { assessmentList } from './assessments.ts';
import type { ReportChoices } from './choices.ts';
import type { StandingTable } from './competencies.ts';
import { standingTable } from './competencies.ts';
import type { Fact } from './facts.ts';
import { facts } from './facts.ts';
import type { CategoryTable, CourseGradeLine } from './grades.ts';
import { categoryTable, courseGradeLine } from './grades.ts';
import type { LegendLevel } from './legend.ts';
import { legend } from './legend.ts';
import type { Letterhead } from './letterhead.ts';
import { continuedLine, letterhead } from './letterhead.ts';

export interface ReportParts {
  readonly letterhead: Letterhead;
  readonly continuedLine: string;
  readonly courseGrade: CourseGradeLine;
  readonly categories: CategoryTable | null;
  readonly competencies: StandingTable | null;
  /** Strongest Now and Next Focus, under the competencies. */
  readonly facts: readonly Fact[];
  readonly legend: readonly LegendLevel[];
  readonly assessments: AssessmentList | null;
}

export interface ReportPartsRead {
  readonly state: ReportCardState;
  /** Null when there is nothing to print (data-api/reportCard.ts, ReportCardRead). */
  readonly parts: ReportParts | null;
}

export const partsOf = (card: ReportCard, reportName: string, choices: ReportChoices): ReportParts => ({
  letterhead: letterhead(card, reportName, choices.letterhead),
  continuedLine: continuedLine(card, choices.letterhead),
  courseGrade: courseGradeLine(card),
  categories: categoryTable(card, choices.assessments),
  competencies: standingTable(card, choices.competencies),
  facts: facts(card, choices.competencies),
  legend: legend(card),
  assessments: assessmentList(card, choices.assessments),
});

/** `report`: its number. `reportName`: what the class calls it. */
export function readReportParts(
  classId: ClassId,
  studentId: StudentId,
  report: number,
  reportName: string,
  choices: ReportChoices,
): ReportPartsRead {
  const { state, card } = readReportCard(classId, studentId, report);
  return { state, parts: card && partsOf(card, reportName, choices) };
}
