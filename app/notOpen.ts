// What a page says in place of a class that did not open.
import type { NotOpen } from './useClassFor.ts';

export const NOT_LOADED = 'This Class Didn’t Load';
export const CHECK = 'Check your internet connection, then try again. Nothing you saved is lost.';
const CANT = 'This Class Can’t Be Opened';

export const NOT_OPEN: Readonly<Record<NotOpen, { readonly title: string; readonly why: string }>> = {
  'not read': { title: NOT_LOADED, why: CHECK },
  failed: { title: NOT_LOADED, why: 'Something went wrong. Nothing you saved is lost.' },
  'not theirs': { title: CANT, why: 'It was deleted, or it isn’t one of your classes.' },
  archived: { title: CANT, why: 'This class is archived. Archived classes aren’t in the new FullVision yet.' },
  'another opened': {
    title: 'This Page Didn’t Open',
    why: 'Another class was opened while this one was on its way.',
  },
};
