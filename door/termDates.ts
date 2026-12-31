// A class's reporting terms as a teacher types them. The rules and the schools' published dates are the same for either
// layer: only the day it is comes from the class.
import type { ClassId } from './ids.ts';
import { dayIn, layer } from './parts.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import type { Term } from './classes.ts';
import {
  REPORTING_TERMS_MAX,
  normalizeTermOrdinals,
  reportingTermsError,
  semesterTwoStart,
  termSpanOf,
  termsInSpan,
} from '../shared/data-courses-terms.ts';
import {
  REPORTING_TERM_PRESETS,
  reportingTermPreset,
  reportingTermReportNames,
  reportingTermSchoolGroups,
  reportingTermsSchoolMatch,
} from '../shared/reporting-term-presets.ts';

/** A term being typed. Its days are YYYY-MM-DD, '' until picked. */
export interface TermDates {
  /** Its report's number. Null for one just added. */
  readonly number: number | null;
  readonly name: string;
  readonly starts: string;
  readonly ends: string;
}

/** This Class Runs: the full year, Semester 1 or Semester 2. */
export type YearPart = 'full' | 's1' | 's2';

const sent = ({ number, name, starts, ends }: TermDates) => ({
  ordinal: number ?? 0,
  label: name,
  starts_on: starts,
  ends_on: ends,
});

function heard(row: unknown): Term {
  const term = fieldsOf(row);
  return {
    number: numberOf(term['ordinal']) ?? 0,
    name: textOf(term['label']),
    starts: textOf(term['starts_on']),
    ends: textOf(term['ends_on']),
  };
}

export const mostTerms = (): number => REPORTING_TERMS_MAX;

/** In date order. Terms already in order keep their numbers, so written reports stay with theirs. */
export const numberTerms = (terms: readonly TermDates[]): readonly Term[] =>
  normalizeTermOrdinals(terms.map(sent)).map(heard);

/** Why the data layer won't take them. Null when it will. */
export const termsError = (terms: readonly TermDates[]): string | null => reportingTermsError(terms.map(sent));

/** Of a whole year's terms, those in that part. */
export const termsOfPart = (whole: readonly Term[], part: YearPart): readonly Term[] =>
  termsInSpan(whole.map(sent), part, semesterTwoStart(whole.map(sent))).map(heard);

/** The part these run, of the whole year they were cut from. */
export function partOfYear(terms: readonly TermDates[], whole: readonly Term[]): YearPart {
  const part = termSpanOf(terms.map(sent), semesterTwoStart(whole.map(sent)));
  return part === 's1' || part === 's2' ? part : 'full';
}

interface School {
  readonly id: string;
  readonly name: string;
  /** Its semester turnaround isn't published, so Semester 2 is taken to start on Feb 1. */
  readonly isGuess: boolean;
}

export interface SchoolGroup {
  readonly name: string;
  readonly schools: readonly School[];
}

export const readSchools = (): readonly SchoolGroup[] =>
  listOf(reportingTermSchoolGroups()).map(row => {
    const group = fieldsOf(row);
    const schools = listOf(group['schools']).map(fieldsOf);
    return {
      name: textOf(group['label']),
      schools: schools.map(school => ({
        id: textOf(school['id']),
        name: textOf(school['name']),
        isGuess: textOf(school['assumed']) !== '',
      })),
    };
  });

/** "2026-2027", the one school year they are loaded for. */
export const schoolDatesYear = (): string => REPORTING_TERM_PRESETS.schoolYear;

/** A school's whole year. Null for a day outside that year, or a school that isn't listed. */
export const schoolTerms = (schoolId: string, today: string): readonly Term[] | null =>
  reportingTermPreset(schoolId, today)?.map(heard) ?? null;

export interface SchoolMatch {
  readonly id: string;
  readonly name: string;
  /** How its district ends a term. */
  readonly endRule: string;
  readonly whole: readonly Term[];
  /** For each of the terms asked about, the report that closes it. '' for none. */
  readonly reports: readonly string[];
}

/** The school whose dates these are, or null. */
export function schoolOf(terms: readonly TermDates[]): SchoolMatch | null {
  const rows = terms.map(sent);
  const match = reportingTermsSchoolMatch(rows);
  if (!match) return null;
  return {
    id: match.school.id,
    name: match.school.name,
    endRule: match.district?.termRule ?? '',
    whole: match.school.terms.map((term, at) => ({ ...heard(term), number: at + 1 })),
    reports: listOf(reportingTermReportNames(rows)).map(textOf),
  };
}

/** Today where the class is, or where this device is. */
export const todayFor = (classId: ClassId | null): string =>
  classId ? layer().today(classId) : dayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
