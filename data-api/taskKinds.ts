// The kinds of task a piece of work can be, and BC's Core Competencies it can name.
import type { CoreChoice } from './newAssessment.ts';
import './layer.ts';
import {
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  ASSESSMENT_TYPE_MAX_LENGTH,
  CORE_COMPETENCIES,
  assessmentTypeKey,
  assessmentTypeLabel,
} from '../shared/constants.ts';

/** The kinds of task every class is offered, and those kept only on work that has one. */
export const KINDS: readonly string[] = ASSESSMENT_TYPES;

export const OLD_KINDS: readonly string[] = ASSESSMENT_TYPES_RETIRED;

export const KIND_LENGTH = ASSESSMENT_TYPE_MAX_LENGTH;

/** "Oral", or "No Type" for ''. */
export const kindName = (kind: string): string => assessmentTypeLabel(kind);

/** A typed kind as it is stored. '' for none. */
export const cleanKind = (typed: string): string => assessmentTypeKey(typed);

/** BC's Core Competencies, in their own order. */
export const CORE: readonly CoreChoice[] = CORE_COMPETENCIES.map(({ id, label, color }) => ({
  code: id,
  name: label,
  colour: color,
}));
