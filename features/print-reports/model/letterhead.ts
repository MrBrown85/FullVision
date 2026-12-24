// The top of a report, and the line that starts each later side.
import type { ReportCard } from '../../../data-api/reportCard.ts';
import type { LetterheadChoices } from './choices.ts';
import { termDays } from './dates.ts';

interface LetterheadDetail {
  readonly label: string;
  readonly value: string;
}

export interface Letterhead {
  /** "Sullivan Heights Secondary · Science 8 · Block A · Term 1". */
  readonly title: string;
  readonly name: string;
  readonly details: readonly LetterheadDetail[];
  readonly hasStudentPageCode: boolean;
}

const joined = (parts: readonly string[]): string => parts.filter(Boolean).join(' · ');

const nameOf = ({ header }: ReportCard, { name }: LetterheadChoices): string =>
  name === 'first' ? header.firstName : header.preferredName;

/** `reportName`: what the class calls this report. The term's own name comes before its dates when it is another. */
export function letterhead(card: ReportCard, reportName: string, choices: LetterheadChoices): Letterhead {
  const { school, className, block, teacher, studentNumber, term, hasStudentPage } = card.header;
  const days = term && choices.termDates ? termDays(term.starts, term.ends) : '';
  const details = [
    { label: 'Term', value: days && joined([term && term.name !== reportName ? term.name : '', days]) },
    { label: 'Teacher', value: choices.teacher ? teacher : '' },
    { label: 'Student No.', value: choices.studentNumber ? studentNumber : '' },
  ];
  return {
    title: joined([choices.school ? school : '', className, block, reportName]),
    name: nameOf(card, choices),
    details: details.filter(({ value }) => value),
    hasStudentPageCode: choices.studentPageCode && hasStudentPage,
  };
}

/** "Ava Lee · Science 8 · Block A (continued)". */
export const continuedLine = (card: ReportCard, choices: LetterheadChoices): string =>
  `${joined([nameOf(card, choices), card.header.className, card.header.block])} (continued)`;
