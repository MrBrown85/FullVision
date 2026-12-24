// Pages of work the Mac app has made of the teacher's files. It keeps the pictures itself and hands over their names: here
// each is a page as the web makes one (workPages.ts). A file's own name goes no further than the page it is matched on.
import { fieldsOf } from './check.ts';
import './layer.ts';
import '../shared/photo-shrink.ts';
import { AddWorkFiles } from '../shared/add-work-files.ts';
import { UNREADABLE } from './scanLimits.ts';
import type { WorkPage } from './workPages.ts';

export interface MadeWorkPage {
  /** What the app calls the picture, and the small one. */
  readonly photo: string;
  readonly photoBytes: number;
  readonly thumb: string;
  readonly thumbBytes: number;
  readonly hash: string;
  readonly width: number;
  readonly height: number;
}

const picture = (name: string, bytes: number): Blob => {
  const { file } = fieldsOf(Reflect.get(globalThis, 'FullVisionTeacher'));
  const blob: unknown = typeof file === 'function' ? Reflect.apply(file, null, [name, bytes, 'image/jpeg']) : null;
  if (blob instanceof Blob) return blob;
  throw new Error('Only the app can hand over a page.');
};

export const pageFrom = ({ photo, photoBytes, thumb, thumbBytes, ...rest }: MadeWorkPage): WorkPage => ({
  ...rest,
  blob: picture(photo, photoBytes),
  thumb: picture(thumb, thumbBytes),
});

/** Where a screen of the app finds a page's pictures. */
export interface PageLook {
  readonly photo: string;
  readonly thumb: string;
}

export const lookOf = ({ blob, thumb }: WorkPage): PageLook => ({
  photo: URL.createObjectURL(blob),
  thumb: URL.createObjectURL(thumb),
});

/** The app lets go of the pictures. One waiting to go to the server stays. */
export function letPagesGo(pages: readonly WorkPage[]): void {
  for (const { photo, thumb } of pages.map(lookOf)) for (const address of [photo, thumb]) URL.revokeObjectURL(address);
}

/** Why the app couldn't use a file. */
const WHY_UNREAD = ['office', 'locked', 'too_long', 'unreadable'] as const;
export type WhyUnread = (typeof WHY_UNREAD)[number];

export function unreadWords(why: WhyUnread): string {
  if (why === 'unreadable') return UNREADABLE;
  const isPdf = why !== 'office';
  const reason = why === 'too_long' ? 'too_many_pages' : why === 'locked' ? 'unreadable' : why;
  return String(AddWorkFiles.refusal({ reason, kind: isPdf ? 'pdf' : '', locked: why === 'locked' }));
}
