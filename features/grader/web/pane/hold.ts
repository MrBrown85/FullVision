// Keeps the spot the teacher is looking at where it is while the pages change size under it.
import type { PageId } from '../../../../data-api/ids.ts';

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A spot on one sheet, by how far across and down it, and where it stays in the window: null for the pane's middle. */
interface Spot {
  readonly sheet: Element;
  readonly across: number;
  readonly down: number;
  readonly at: Point | null;
}

/** The glide's 180ms and a little room. */
const GLIDE = 240;

const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function middleOf(pane: HTMLElement): Point {
  const { left, top } = pane.getBoundingClientRect();
  return { x: left + pane.clientWidth / 2, y: top + pane.clientHeight / 2 };
}

const sheetsIn = (pane: HTMLElement) => [...pane.querySelectorAll<HTMLElement>('[data-sheet]')];

/** The sheet nearest a point: the one it is on, or else the closest. */
function nearest(pane: HTMLElement, { x, y }: Point): HTMLElement | null {
  const farOff = (sheet: HTMLElement) => {
    const { left, right, top, bottom } = sheet.getBoundingClientRect();
    return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
  };
  const far = sheetsIn(pane).map(sheet => ({ sheet, off: farOff(sheet) }));
  return (
    far.reduce<(typeof far)[number] | null>((best, one) => (best && best.off <= one.off ? best : one), null)?.sheet ??
    null
  );
}

function spotIn(pane: HTMLElement, at: Point | null): Spot | null {
  const { x, y } = at ?? middleOf(pane);
  const sheet = nearest(pane, { x, y });
  if (!sheet) return null;
  const { left, top, width, height } = sheet.getBoundingClientRect();
  return { sheet, across: width && (x - left) / width, down: height && (y - top) / height, at };
}

function putBack(pane: HTMLElement, { sheet, across, down, at }: Spot): void {
  if (!sheet.isConnected) return;
  const { x, y } = at ?? middleOf(pane);
  const { left, top, width, height } = sheet.getBoundingClientRect();
  pane.scrollLeft += left + across * width - x;
  pane.scrollTop += top + down * height - y;
}

export function makeHold() {
  let held: { readonly spot: Spot; readonly glides: boolean } | null = null;
  let ends: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;

  const stop = () => {
    clearTimeout(ends);
    cancelAnimationFrame(frame);
    held = null;
  };

  /** Before the pages change size. `glides`: a zoom, a fit or a turn, which the styles ease while `data-glide` is there. A
      zoom pressed before the last has landed keeps that one's spot, or three quick presses would drift. */
  const begin = (pane: HTMLElement | null, glides: boolean, at: Point | null = null) => {
    if (!pane || (!glides && held?.glides)) return;
    const had = glides && !at && held?.glides && !held.spot.at && held.spot.sheet.isConnected ? held.spot : null;
    const spot = had ?? spotIn(pane, at);
    stop();
    delete pane.dataset['glide'];
    if (!spot) return;
    held = { spot, glides: glides && !isCalm() };
    if (!held.glides) return;
    pane.dataset['glide'] = '';
    const follow = () => {
      putBack(pane, spot);
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    ends = setTimeout(() => {
      stop();
      delete pane.dataset['glide'];
      putBack(pane, spot);
    }, GLIDE);
  };

  return {
    begin,
    stop,
    /** Once they have. */
    settle: (pane: HTMLElement | null) => {
      if (!pane || !held) return;
      putBack(pane, held.spot);
      if (!held.glides) held = null;
    },
  };
}

export type Hold = ReturnType<typeof makeHold>;

/** The page nearest the pane's middle, which Rotate turns. A sheet of writing is none. */
export function pageInView(pane: HTMLElement, pages: readonly { readonly id: PageId }[]): PageId | null {
  const photos = sheetsIn(pane).filter(sheet => sheet.dataset['sheet'] !== 'writing');
  const { x, y } = middleOf(pane);
  const off = photos.map(sheet => {
    const { left, right, top, bottom } = sheet.getBoundingClientRect();
    return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
  });
  return pages[off.indexOf(Math.min(...off))]?.id ?? null;
}
