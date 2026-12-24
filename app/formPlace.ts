// Where the teacher was on Assignments when they opened an assessment's form. Back, Cancel and Save bring them there again:
// the same cards open, the same bar selected, the same scroll, and the keyboard on what opened the form
// (.claude/DECIDED-DEC24.md, 4). Leaving the form for anywhere else lets it go.
import { useEffect } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import type { PageKept } from '../features/assignments/web/pageKept.ts';
import { NEW_ASSESSMENT_PAGE } from './pages.ts';

/** What opened the form: which of the page's elements like it, counted from 0. */
interface Opener {
  readonly like: string;
  readonly at: number;
}

let place: { readonly classId: ClassId; readonly kept: PageKept; readonly opener: Opener | null } | null = null;
let opener: Opener | null = null;

const isForm = (address: string): boolean => address.split('?')[0] === NEW_ASSESSMENT_PAGE;

/** A line of a menu opened it, and the keyboard goes back to what the menu was opened from. */
export function openedFromMenu(address: string): void {
  if (!isForm(address)) return;
  const edited = new URLSearchParams(address.split('?')[1]).get('edit');
  const id = edited && CSS.escape(edited);
  opener = id ? { like: `[data-more="${id}"], [data-bar="${id}"]`, at: 0 } : { like: '[data-go-today]', at: 0 };
}

/** Hears a press on a link to the form, while Assignments is open. */
export function useFormLinks(): void {
  useEffect(() => {
    const pressed = ({ target }: Event) => {
      const link = target instanceof Element ? target.closest('a[href]') : null;
      const href = link?.getAttribute('href') ?? '';
      if (!link || !isForm(href)) return;
      const like = `a[href="${CSS.escape(href)}"]`;
      opener = { like, at: [...document.querySelectorAll(like)].indexOf(link) };
    };
    document.addEventListener('click', pressed, true);
    return () => document.removeEventListener('click', pressed, true);
  }, []);
}

/** As Assignments is left. Kept only while the form is what opened. */
export function keepPlace(classId: ClassId, kept: PageKept): void {
  place = isForm(window.location.pathname) ? { classId, kept, opener } : null;
  opener = null;
}

export const isLeavingForForm = (): boolean => isForm(window.location.pathname);

export const placeKept = (classId: ClassId): PageKept | null => (place?.classId === classId ? place.kept : null);

/** Once Assignments is drawn again as it was. */
export function backToOpener(): void {
  const was = place?.opener;
  place = null;
  if (!was) return;
  document.querySelectorAll<HTMLElement>(was.like)[was.at]?.focus({ preventScroll: true });
}

/** As the form is left for anywhere but Assignments. */
export function forgetPlace(): void {
  if (window.location.pathname !== '/assignments') place = null;
}
