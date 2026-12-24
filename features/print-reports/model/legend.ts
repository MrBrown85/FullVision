// The BC Proficiency Scale, in the Ministry's own words.
import type { ReportCard } from '../../../data-api/reportCard.ts';

export interface LegendLevel {
  readonly level: string;
  /** Printed in bold, before `meaning`. */
  readonly key: string;
  readonly meaning: string;
}

const MEANING = 'understanding of the concepts and competencies relevant to the expected learning';

const LEVELS: readonly LegendLevel[] = [
  { level: 'Emerging', key: 'Initial', meaning: MEANING },
  { level: 'Developing', key: 'Partial', meaning: MEANING },
  { level: 'Proficient', key: 'Complete', meaning: MEANING },
  { level: 'Extending', key: 'Sophisticated', meaning: MEANING },
];

/** None in a Letter class, which isn't offered the legend. */
export const legend = ({ gradingStyle }: ReportCard): readonly LegendLevel[] =>
  gradingStyle === 'letter' ? [] : LEVELS;
