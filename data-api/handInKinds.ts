// What students can be asked to hand in.
import type { HandInAsked, WorkKind } from './workAsked.ts';

/** What a new assessment starts with. */
export const FIRST_WORK: HandInAsked = {
  takes: false,
  kinds: ['photos', 'files', 'writing'],
  minutes: null,
  isEach: false,
  takesLate: true,
  late: 'keep',
  until: '',
  showsFeedback: true,
  ownGroups: 'no',
  ownMost: null,
};

/** In the order they are offered. */
export const KINDS: readonly WorkKind[] = ['photos', 'files', 'writing', 'recording', 'link'];
