// How a student's work is laid out beside the grading: the fits, the zoom steps, and the size of each page.
import type { WorkFit, WorkView } from '../../../data-api/workView.ts';
import { LABELS } from './labels.ts';

const STEPS = [50, 75, 100, 125, 150, 175, 200, 300] as const;
const IN_MENU = [50, 100, 150, 200, 300] as const;
/** Between pages, in pixels. */
export const PAGE_GAP = 12;
/** A sheet of paper: its width over its height. */
export const LETTER = 8.5 / 11;

export const FIT_NAMES: Readonly<Record<WorkFit, string>> = {
  width: LABELS.fitWidth,
  page: LABELS.wholePage,
  all: LABELS.sideBySide,
};

/** One page has no Side by Side. */
export const fitsFor = (pages: number): readonly WorkFit[] =>
  pages > 1 ? ['width', 'page', 'all'] : ['width', 'page'];

/** The fit kept, for this many pages: Side by Side of one is the whole of it. */
export const fitNow = (fit: WorkFit, pages: number): WorkFit => (fit === 'all' && pages < 2 ? 'page' : fit);

/** A zoom kept by an older FullVision that is no step now is 100%. */
export const zoomNow = (zoom: number): number => STEPS.find(step => step === zoom) ?? 100;

/** − (-1) or + (1). Null at its end. */
export const zoomStep = (zoom: number, way: -1 | 1): number | null =>
  (way > 0 ? STEPS.find(step => step > zoom) : STEPS.filter(step => step < zoom).at(-1)) ?? null;

/** The zoom's menu: the fits, then the percents, with the one that is on always among them. */
export function zoomChoices(zoom: number, pages: number): readonly { readonly id: string; readonly name: string }[] {
  const percents = [...new Set([...IN_MENU, zoom])].sort((a, b) => a - b);
  return [
    ...fitsFor(pages).map(id => ({ id, name: FIT_NAMES[id] })),
    ...percents.map(each => ({ id: String(each), name: `${each}%` })),
  ];
}

/** Which of them is ticked: the fit while it is the whole of it. */
export const zoomOn = (fit: WorkFit, zoom: number): string => (zoom === 100 ? fit : String(zoom));

/** What a choice in that menu changes. A fit chosen is the whole of it: 100%. */
export function zoomChosen(id: string, pages: number): Partial<WorkView> {
  const fit = fitsFor(pages).find(each => each === id);
  return fit ? { fit, zoom: 100 } : { zoom: zoomNow(Number(id)) };
}

/** A quarter turn on. It goes past a whole turn, so the page never spins back. */
export const turned = (turn: number): number => turn + 90;

/** Side by Side: every page in view, up to three in a row, four as two by two, five or six in threes, more in fours. */
export function gridOf(pages: number): { readonly across: number; readonly down: number } {
  const across = pages <= 3 ? Math.max(1, pages) : pages === 4 ? 2 : pages <= 6 ? 3 : 4;
  return { across, down: Math.min(3, Math.ceil(pages / across)) };
}

export interface Room {
  readonly width: number;
  readonly height: number;
}

/** Side by Side keeps its rows as it is zoomed: how wide they are, for pages this wide. */
export function rowsWidth(widths: readonly number[]): number {
  const { across } = gridOf(widths.length);
  return across * Math.max(0, ...widths) + (across - 1) * PAGE_GAP;
}

/** How wide a page is drawn, before the zoom. `shape`: its width over its height as it shows, turned or not. */
function widthFor(fit: WorkFit, room: Room, shape: number, pages: number): number {
  if (fit === 'width') return room.width;
  if (fit === 'page') return Math.min(room.width, room.height * shape);
  const { across, down } = gridOf(pages);
  return Math.min(
    (room.width - (across - 1) * PAGE_GAP) / across,
    ((room.height - (down - 1) * PAGE_GAP) / down) * shape,
  );
}

/** A page in pixels: the sheet as it shows, and the page inside it, which keeps its own shape as it turns. */
export interface PageSize {
  readonly sheet: Room;
  readonly page: Room;
}

export function pageSize(
  view: Pick<WorkView, 'fit' | 'zoom'>,
  room: Room,
  shape: number,
  turn: number,
  pages: number,
): PageSize {
  const isOnSide = turn % 180 !== 0;
  const shown = isOnSide ? 1 / shape : shape;
  const width = Math.max(40, Math.floor((widthFor(view.fit, room, shown, pages) * view.zoom) / 100));
  const sheet = { width, height: Math.round(width / shown) };
  return { sheet, page: isOnSide ? { width: sheet.height, height: sheet.width } : sheet };
}

/** Past 100% the work moves every way: it has half the pane to spare on each side, so some of it is always in view. */
export const roomToMove = (zoom: number, pane: Room): Room =>
  zoom > 100 ? { width: Math.round(pane.width / 2), height: Math.round(pane.height / 2) } : { width: 0, height: 0 };
