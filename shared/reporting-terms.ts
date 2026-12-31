/* reporting-terms.ts: a class's reporting terms: what a list of them may be, their numbers, and the part of the year they
   cover. */
import { reportingTermsSchoolMatch } from './reporting-term-presets.ts';

/* ── Reporting terms ───────────────────────────────────────────
   Up to six per class, stored on the course row as reporting_terms and
   carried in the course config blob with the server's keys:
   { ordinal: 1..6, label, starts_on: 'YYYY-MM-DD', ends_on: 'YYYY-MM-DD' }.
   docs/DECISIONS.md, "Reporting periods". */
export const REPORTING_TERMS_MAX = 6;

const _DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Why a list of terms can't be saved, or null when it can. The server's
 * check constraint enforces the same rules except overlap.
 **/
export function reportingTermsError(terms: FvReportingTerm[]): string | null {
  if (!Array.isArray(terms)) return 'Terms must be a list.';
  if (terms.length > REPORTING_TERMS_MAX) return 'A class can have up to ' + REPORTING_TERMS_MAX + ' terms.';
  const seen: Record<number, boolean> = {};
  for (let i = 0; i < terms.length; i++) {
    const t = (terms[i] || {}) as FvReportingTerm;
    const n = Number(t.ordinal);
    if (!Number.isInteger(n) || n < 1 || n > REPORTING_TERMS_MAX) return 'Each term needs a number from 1 to 6.';
    if (seen[n]) return 'Two terms have the same number.';
    seen[n] = true;
    if (!String(t.label || '').trim()) return 'Every term needs a name.';
    if (!_DATE_ONLY_RE.test(t.starts_on || '') || !_DATE_ONLY_RE.test(t.ends_on || ''))
      return 'Every term needs a start date and an end date.';
    if (t.starts_on > t.ends_on) return (t.label || 'A term') + ' ends before it starts.';
  }
  const sorted = terms.slice().sort(function (a, b) {
    return a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : 0;
  });
  for (let j = 1; j < sorted.length; j++) {
    if (sorted[j].starts_on <= sorted[j - 1].ends_on)
      return (sorted[j - 1].label || 'A term') + ' and ' + (sorted[j].label || 'the next term') + ' overlap.';
  }
  return null;
}

/** Number a list of terms in start-date order. Terms keep the numbers they
 * have when those rise with the dates, so a Semester 2 class keeps the
 * school's Terms 3 and 4 (DECISIONS, Reporting periods 9); a term without one
 * takes the next number. Numbers out of date order, or past 6, give 1..n.
 **/
export function normalizeTermOrdinals(terms: B20TermInput[] | null | undefined): FvReportingTerm[] {
  const rows = (terms || []).map(function (t) {
    return {
      ordinal: Number(t.ordinal),
      label: String(t.label || '').trim(),
      starts_on: String(t.starts_on || ''),
      ends_on: String(t.ends_on || ''),
    };
  });
  rows.sort(function (a, b) {
    return a.starts_on < b.starts_on ? -1 : a.starts_on > b.starts_on ? 1 : 0;
  });
  // Numbers already given must rise with the dates; if they don't, they are
  // stale and every term is renumbered 1..n.
  const given = rows
    .map(function (t) {
      return t.ordinal;
    })
    .filter(function (n) {
      return Number.isInteger(n) && n >= 1;
    });
  const keep = given.every(function (n, i) {
    return i === 0 || n > given[i - 1];
  });
  let prev = 0;
  rows.forEach(function (t) {
    t.ordinal = keep && Number.isInteger(t.ordinal) && t.ordinal > prev ? t.ordinal : prev + 1;
    prev = t.ordinal;
  });
  if (prev > REPORTING_TERMS_MAX)
    rows.forEach(function (t, i) {
      t.ordinal = i + 1;
    });
  return rows;
}

/** The day Semester 2 starts for a set of terms: the school's Semester 2 term
 * start when they are a school's preset terms, else Feb 1 of their school year.
 **/
export function semesterTwoStart(terms: B20TermInput[] | null | undefined, fallbackDate?: string): string | null {
  const match = reportingTermsSchoolMatch(terms);
  if (match && match.semesterTwoStart) return match.semesterTwoStart;
  const first = ((terms || []) as B20TermInput[])
    .map(function (t) {
      return t.starts_on;
    })
    .filter(Boolean)
    .sort()[0];
  const d = String(first || fallbackDate || '');
  const y = parseInt(d.slice(0, 4), 10);
  const m = parseInt(d.slice(5, 7), 10);
  if (!y || !m) return null;
  return (m >= 8 ? y + 1 : y) + '-02-01';
}

/** The terms of `rows` that fall in a span: Semester 1 is every term that
 * ends before `sem2Start`, Semester 2 every term that starts on or after it.
 * A term that runs across the turnaround belongs to neither.
 **/
export function termsInSpan<T extends { ends_on: string; starts_on: string }>(
  rows: T[] | null | undefined,
  span: string,
  sem2Start: string | null | undefined,
): T[] {
  if (span !== 's1' && span !== 's2') return (rows || []).slice();
  if (!sem2Start) return (rows || []).slice();
  return (rows || []).filter(function (r) {
    return span === 's1' ? r.ends_on < sem2Start : r.starts_on >= sem2Start;
  });
}

/** 'full', 's1' or 's2' for the terms a class carries. No terms is full.
 **/
export function termSpanOf(
  terms: { starts_on: string; ends_on: string }[] | null | undefined,
  sem2Start: string | null | undefined,
): string {
  const list = terms || [];
  if (!list.length || !sem2Start) return 'full';
  const inS1 = termsInSpan(list, 's1', sem2Start).length;
  const inS2 = termsInSpan(list, 's2', sem2Start).length;
  if (inS1 === list.length) return 's1';
  if (inS2 === list.length) return 's2';
  return 'full';
}
