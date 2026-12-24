// The Next Report card: which report is next, how many of its comments are approved, and when it ends.
import type { NextReport } from '../../../data-api/glance.ts';
import { LABELS } from './labels.ts';

export interface NextReportCard {
  /** How many are ready, '—' with no report dates. */
  readonly value: string;
  /** "of 26 ready", '' with no report dates. */
  readonly after: string;
  /** Of the bar, in percent. */
  readonly fill: number;
  /** "Report 2", or that there are no dates. */
  readonly name: string;
  /** "ends ", '' with no day set. */
  readonly ends: string;
  /** "Wed, ", which a short window leaves out. */
  readonly weekday: string;
  /** "Jun 30". */
  readonly day: string;
  readonly spoken: string;
}

const inWords = (day: string, words: Intl.DateTimeFormatOptions): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { ...words, timeZone: 'UTC' });

export function nextReportCard(report: NextReport | null, students: number): NextReportCard {
  const { ready = 0, name = '', ends = '', hasEnded = false } = report ?? {};
  const spoken = `Next report: ${ready} of ${students} comments ready${name && `, ${name}`}: open Write Comments`;
  if (!report)
    return { value: '—', after: '', fill: 0, name: LABELS.noReportDates, ends: '', weekday: '', day: '', spoken };
  return {
    value: String(ready),
    after: `of ${students} ready`,
    fill: students ? (ready / students) * 100 : 0,
    name,
    ends: ends && (hasEnded ? 'ended ' : 'ends '),
    weekday: ends && `${inWords(ends, { weekday: 'short' })}, `,
    day: ends && inWords(ends, { month: 'short', day: 'numeric' }),
    spoken,
  };
}
