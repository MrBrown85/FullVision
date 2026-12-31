// The pictures of the pages students have in, as the phone app shows them: small or whole, many at once.
import { whenCame } from '../data-api/addWorkParts.ts';
import type { Cell } from './marks.ts';
import type { PictureSize } from './studentWork.ts';
import { letGo, openPicture } from './studentWork.ts';
import type { PageId, ClassId } from './ids.ts';
import { toPageId } from './ids.ts';
import { layer } from './parts.ts';
import { pagesIn } from './whatCame.ts';

export interface PagesIn {
  /** "Oct 30, 8:41 pm". '' when not known. */
  readonly when: string;
  readonly pages: readonly PageId[];
}

/** The page an image is for, and the student whose work it is in. */
export interface PagePlace {
  readonly cell: Cell;
  readonly pageId: PageId;
}

/** One screen's pictures. */
export interface Pictures {
  /** Puts each page's picture in its <img data-work-pic>, once it comes: small, or whole where the image says
      data-work-which="page". With data-work-first="thumb" too, the small one shows while the whole one is on its way. */
  readonly show: (root: Element, classId: ClassId, placeOf: (img: Element) => PagePlace | null) => void;
  /** Lets go of those that no image on the page shows. */
  readonly sweep: () => void;
  readonly letGo: () => void;
}

/** The pages a student has in themselves. */
export function readPagesIn({ classId, studentId, assessmentId }: Cell): PagesIn {
  const sent = layer().handins.latest(classId, { student: studentId, work: assessmentId });
  return { when: whenCame(sent?.at ?? ''), pages: sent ? pagesIn(sent).map(({ id }) => toPageId(id)) : [] };
}

/** `address`: null until it has come. */
interface Held {
  readonly coming: Promise<string | null>;
  address: string | null;
}

const keyOf = (pageId: PageId, size: PictureSize): string => `${pageId} ${size}`;

const sizeOf = (img: Element): PictureSize => (img.getAttribute('data-work-which') === 'page' ? 'page' : 'thumb');

/** Each picture's address, asked for once and kept until it is let go. */
class Addresses {
  readonly #held = new Map<string, Held>();

  open({ cell, pageId }: PagePlace, size: PictureSize): Held {
    const key = keyOf(pageId, size);
    const already = this.#held.get(key);
    if (already) return already;
    const coming = openPicture(cell, pageId, size);
    const picture: Held = { coming, address: null };
    this.#held.set(key, picture);
    coming
      .then(address => {
        const isHeld = this.#held.get(key) === picture;
        picture.address = address;
        if (address && !isHeld) letGo(address);
        if (!address && isHeld) this.#held.delete(key); // asked for again the next time
      })
      .catch(reportError);
    return picture;
  }

  isHeld = (pageId: PageId, size: PictureSize, picture: Held): boolean =>
    this.#held.get(keyOf(pageId, size)) === picture;

  /** `isUsed` of null: one still on its way. */
  drop(isUsed: (address: string | null) => boolean): void {
    for (const [key, { address }] of this.#held) {
      if (isUsed(address)) continue;
      this.#held.delete(key);
      if (address) letGo(address);
    }
  }
}

const IMAGES = 'img[data-work-pic]';

export function holdPictures(): Pictures {
  const addresses = new Addresses();
  // What each image shows whole, and what it is to show once that comes.
  const [shown, wanted] = [new WeakMap<Element, string>(), new WeakMap<Element, string>()];

  /** `size` stands in for the image's own until that is here. */
  async function put(img: HTMLImageElement, place: PagePlace, size: PictureSize) {
    const { pageId } = place;
    const own = keyOf(pageId, sizeOf(img));
    const picture = addresses.open(place, size);
    const address = await picture.coming;
    const isStill = addresses.isHeld(pageId, size, picture) && img.isConnected && wanted.get(img) === own;
    if (!address || !isStill || shown.get(img) === own) return;
    img.src = address;
    if (size === sizeOf(img)) shown.set(img, own);
  }

  return {
    show: (root, _classId, placeOf) => {
      for (const img of root.querySelectorAll<HTMLImageElement>(IMAGES)) {
        const place = placeOf(img);
        const own = place && keyOf(place.pageId, sizeOf(img));
        if (!own || shown.get(img) === own) continue;
        wanted.set(img, own);
        if (img.getAttribute('data-work-first') === 'thumb') put(img, place, 'thumb').catch(reportError);
        put(img, place, sizeOf(img)).catch(reportError);
      }
    },
    sweep: () => {
      const used = new Set([...document.querySelectorAll(IMAGES)].map(img => img.getAttribute('src')));
      addresses.drop(address => address === null || used.has(address));
    },
    letGo: () => addresses.drop(() => false),
  };
}
