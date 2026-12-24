// What + New Rubric offers.
import type { ScoringGuide } from '../../../data-api/rubricStarts.ts';
import type { RubricStyle } from '../../../data-api/wholeRubric.ts';

export interface RubricStart {
  readonly style: RubricStyle;
  /** A guide's key, or '' for the six levels with no words. Null for a blank one of the style. */
  readonly guide: string | null;
  readonly name: string;
  readonly about: string;
}

const PLAIN: readonly RubricStart[] = [
  {
    style: 'standard',
    guide: null,
    name: 'Standard Rubric',
    about: 'One descriptor per level. Pick a level to score.',
  },
  {
    style: 'advanced',
    guide: null,
    name: 'Advanced Rubric',
    about: 'Checkboxes inside each level. Ticks suggest the level.',
  },
  {
    style: 'single_point',
    guide: null,
    name: 'Single-Point Rubric',
    about: 'Only the Proficient standard. Note what to work on and where they went beyond.',
  },
];
const SIX: RubricStart = {
  style: 'advanced',
  guide: '',
  name: 'Six-Point Rubric',
  about: 'The BC six-point scale, 6 Superior to 1 Unacceptable, with checkboxes in each score.',
};

/** The six-point ones only where the class has the guides. */
export const starts = (guides: readonly ScoringGuide[]): readonly RubricStart[] =>
  guides.length
    ? [...PLAIN, SIX, ...guides.map(({ key, name, about }) => ({ style: SIX.style, guide: key, name, about }))]
    : PLAIN;
