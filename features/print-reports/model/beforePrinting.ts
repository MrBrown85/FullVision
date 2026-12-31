// What a teacher hears of the reports before they print: whose show F where the Gradebook still says IE, and whose comments
// are not approved. It stops nothing and none of it is on the paper, so it is read beside the reports, never in them.
import type { StudentId } from '../../../data-api/ids.ts';
import type { StudentComment } from '../../../data-api/reportComments.ts';
import { LABELS } from './labels.ts';
import type { PrintedPart, StudentReport } from './report.ts';

export interface ToHear {
  readonly saysF: ReadonlySet<StudentId>;
  readonly needsApproval: ReadonlySet<StudentId>;
}

export interface Warning {
  readonly words: string;
  readonly fix: { readonly name: string; readonly first: StudentId } | null;
}

/** The course grade, where a part prints it: the one letter the Gradebook shows of a student. */
function courseGradeOn(part: PrintedPart): string {
  if (part.kind === 'grade') return part.grade;
  return part.kind === 'standings' ? (part.table.overall?.now ?? '') : '';
}

/** "Developing · F 45%" has the letter F, "Final" has not. */
const has = (letter: 'F' | 'IE', grade: string) => new RegExp(`(^| · )${letter}( |$)`).test(grade);

/** Any of its grades, a category's or an earlier report's too. */
export function saysIe(part: PrintedPart): boolean {
  const others =
    part.kind === 'categories'
      ? part.table.rows.map(({ grade }) => grade)
      : part.kind === 'standings'
        ? [part.table.overall?.before ?? '']
        : [];
  return [courseGradeOn(part), ...others].some(grade => has('IE', grade));
}

const saysF = ({ parts }: StudentReport): boolean => parts.some(part => has('F', courseGradeOn(part)));

const hasComment = ({ parts }: StudentReport): boolean =>
  parts.some(part => part.kind === 'comment' && part.paragraphs.length > 0);

/** `gradebookIe`: whose course grade the Gradebook shows as IE. An F on their report is there because the course is over on it. */
export function toHear(
  reports: readonly StudentReport[],
  comments: readonly StudentComment[],
  gradebookIe: ReadonlySet<StudentId>,
): ToHear {
  const waiting = new Set(comments.flatMap(each => (each.isWritten && !each.isApproved ? [each.studentId] : [])));
  const those = (isOne: (report: StudentReport) => boolean) =>
    new Set(reports.filter(isOne).map(({ studentId }) => studentId));
  return {
    saysF: those(report => gradebookIe.has(report.studentId) && saysF(report)),
    needsApproval: those(report => waiting.has(report.studentId) && hasComment(report)),
  };
}

/** Of these students alone. Nothing, when there is nothing to say of them. */
export function said(
  students: readonly { readonly id: StudentId; readonly name: string }[],
  hear: ToHear,
): readonly Warning[] {
  const waiting = students.filter(({ id }) => hear.needsApproval.has(id));
  const failing = students.filter(({ id }) => hear.saysF.has(id));
  const [first, isAlone] = [waiting[0], waiting.length === 1];
  const who = failing.length === 1 ? `${failing[0]?.name ?? ''} shows` : `${failing.length} students show`;
  return [
    ...(first
      ? [
          {
            words: isAlone
              ? `${first.name}’s comment needs approval. It still prints.`
              : `${waiting.length} comments need approval. They still print.`,
            fix: { name: LABELS.toWriteComments, first: first.id },
          },
        ]
      : []),
    ...(failing.length
      ? [
          {
            words: `${who} F because this report covers the last term. The Gradebook shows IE (Insufficient Evidence) until the course ends.`,
            fix: null,
          },
        ]
      : []),
  ];
}
