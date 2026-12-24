// Turn Every Page: the whole scan upside up, one page after another, and back again.

/** A page's own picture, before Turn Every Page made it another. */
interface Turned<Page> {
  readonly was: Page;
  readonly made: Page;
}

interface TurnStep {
  readonly done: number;
  readonly all: number;
}

export interface EveryPage<Page> {
  /** Null when it isn't running. */
  readonly step: TurnStep | null;
  readonly isTurned: boolean;
  readonly turned: ReadonlyMap<number, Turned<Page>>;
  readonly failed: number;
}

/** Each page of the scan, by its place in it. A turned page takes the place of the one before. */
type Pages<Page> = ReadonlyMap<number, Page>;

export const NOT_TURNED = { step: null, isTurned: false, turned: new Map<number, never>(), failed: 0 } as const;
export const NOT_TURNED_WORDS = 'That page couldn’t be turned. Try again.';

export const withPage =
  <Page>(no: number, was: Page, now: Page) =>
  (pages: Pages<Page>): Pages<Page> =>
    // Turned meanwhile: it stays as it is.
    pages.get(no) === was ? new Map(pages).set(no, now) : pages;

/** Turned back, a page nobody has touched since gets its own first picture. Null when the scan was left. */
export async function turnAll<Page>(
  pages: Pages<Page>,
  { isTurned, turned }: EveryPage<Page>,
  by: { readonly turn: (page: Page) => Promise<Page | null>; readonly isLeft: () => boolean },
  tell: (done: number, turn: ((pages: Pages<Page>) => Pages<Page>) | null) => void,
): Promise<EveryPage<Page> | null> {
  let [done, failed] = [0, 0];
  const now = new Map<number, Turned<Page>>();
  for (const [no, was] of pages) {
    tell((done += 1), null);
    const before = isTurned ? turned.get(no) : undefined;
    const made = before?.made === was ? before.was : await by.turn(was);
    if (by.isLeft()) return null;
    if (!made) failed += 1;
    else if (!isTurned) now.set(no, { was, made });
    if (made) tell(done, withPage(no, was, made));
  }
  return { step: null, isTurned: !isTurned, turned: now, failed };
}

export function turnWords({ step, isTurned, failed }: Omit<EveryPage<unknown>, 'turned'>): string {
  if (step) return `Turning page ${step.done} of ${step.all}…`;
  const how = isTurned
    ? 'Every page is turned. Press it again to turn them back.'
    : 'For a pile fed in upside down. The Turn button on a page turns that page only.';
  return failed ? `${how} ${failed} ${failed === 1 ? 'page' : 'pages'} couldn’t be turned. Try again.` : how;
}
