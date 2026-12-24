// What Write Comments says where there is nobody, or no comment, to show.
import type { ClassState } from '../../../data-api/classes.ts';
import { LABELS } from './labels.ts';

export interface NothingToRead {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

const LOADING: NothingToRead = { title: LABELS.loading, hint: '', canTryAgain: false };
const FAILED: NothingToRead = { title: LABELS.notLoaded, hint: LABELS.notLoadedHint, canTryAgain: true };
export const NO_STUDENTS: NothingToRead = { title: LABELS.noStudents, hint: '', canTryAgain: false };
export const NOT_FOUND: NothingToRead = { title: LABELS.notFound, hint: LABELS.notFoundHint, canTryAgain: false };

const LOADING_BANK: NothingToRead = { title: LABELS.loadingBank, hint: '', canTryAgain: false };
const BANK_FAILED: NothingToRead = { title: LABELS.bankFailed, hint: '', canTryAgain: false };

/** While a student is there and their comment isn't: the sentences, or the class's returned grades, are on their way. */
export const waitingFor = (bank: 'loading' | 'here' | 'failed'): NothingToRead =>
  ({ loading: LOADING_BANK, here: LOADING, failed: BANK_FAILED })[bank];

/** `none` may be said only of a class that is all here, or of this device's copy with no internet. */
export function emptyOf(state: ClassState, none: NothingToRead): NothingToRead {
  if (state === 'failed') return FAILED;
  return state === 'here' || state === 'offline' ? none : LOADING;
}
