// How large the sheets are shown. Nothing here changes what prints, or how many sheets it takes.
import type { PaperSize } from './sides.ts';
import { WIDTH } from './sides.ts';

export type ReportsView = 'one' | 'all';
type FitName = 'auto' | 'width' | 'page' | 'all' | 'class';
/** A way to fit, or a percent. */
export type Zoom = FitName | number;

const PAPER_TALL = { letter: 1056, legal: 1344 };
/** Between two sides in a row, two rows, and over each side for its name. */
export const SPACE = { across: 22, down: 22, name: 24 };

const VIEWS = {
  one: {
    first: 'auto',
    fits: ['auto', 'width', 'page', 'all'],
    percents: [50, 75, 100, 125, 150],
    steps: [30, 50, 60, 75, 90, 100, 125, 150],
  },
  all: { first: 'class', fits: ['class'], percents: [20, 30, 40, 50, 75], steps: [13, 20, 30, 40, 50, 60, 75] },
} as const;

const NAMES: Readonly<Record<FitName, string>> = {
  auto: 'Automatic',
  width: 'Fit Width',
  page: 'Whole Page',
  all: 'All Pages',
  class: 'Whole Class',
};

export const zoomName = (zoom: Zoom): string => (typeof zoom === 'number' ? `${Math.round(zoom)}%` : NAMES[zoom]);

/** The menu's choices. */
export const zoomChoices = (view: ReportsView): readonly { readonly id: string; readonly name: string }[] => [
  ...VIEWS[view].fits.map(id => ({ id, name: NAMES[id] })),
  ...VIEWS[view].percents.map(percent => ({ id: String(percent), name: `${percent}%` })),
];

const least = (view: ReportsView) => VIEWS[view].steps[0];
const most = (view: ReportsView) => VIEWS[view].steps.at(-1) ?? 100;
export const held = (percent: number, view: ReportsView): number =>
  Math.max(least(view), Math.min(most(view), percent));

/** What was kept on this device, or how the view starts. */
export function zoomFrom(kept: string | null, view: ReportsView): Zoom {
  const { first, fits } = VIEWS[view];
  const fit = fits.find(each => each === kept);
  if (fit) return fit;
  const percent = kept && /^\d{2,3}$/.test(kept) ? Number(kept) : 0;
  return percent >= least(view) && percent <= most(view) ? percent : first;
}

/** Where the sheets are shown, inside its edges. */
export interface Pane {
  readonly width: number;
  readonly height: number;
  readonly paper: PaperSize;
  /** How many sides the one student's report has. */
  readonly sides: number;
}

const across = (count: number, { width }: Pane) => (width - 1 - (count - 1) * SPACE.across) / (count * WIDTH);
const down = (rows: number, { height, paper }: Pane) =>
  (height - rows * SPACE.name - (rows - 1) * SPACE.down) / (rows * PAPER_TALL[paper]);

/** The most that fits every side, a sheet's two always side by side. */
function allPages(pane: Pane): number {
  const counts = [1, ...Array.from({ length: Math.ceil(pane.sides / 2) }, (_, i) => (i + 1) * 2)];
  return Math.max(...counts.map(count => Math.min(across(count, pane), down(Math.ceil(pane.sides / count), pane))));
}

/** The scale to show at: 1 is as large as paper. */
export function scaleFor(zoom: Zoom, view: ReportsView, pane: Pane): number {
  if (view === 'all') return (typeof zoom === 'number' ? held(zoom, view) : least(view)) / 100;
  if (typeof zoom === 'number') return held(zoom, view) / 100;
  const two = across(2, pane);
  const fit = {
    width: across(1, pane),
    page: Math.min(down(1, pane), across(1, pane)),
    all: allPages(pane),
    // A sheet's front and back side by side when both can be read, else one side at up to full size.
    auto: Math.min(1, two >= 0.75 ? two : across(1, pane)),
    class: 1,
  }[zoom];
  // Down, never up: a hair too wide would put the back under the front.
  return Math.floor(held(fit * 100, view) * 10) / 1000;
}

/** How many sides stand in a row: an even number when two or more fit, so a sheet's front and back are never split. */
export function sidesAcross(scale: number, pane: Pane): number {
  const room = Math.floor((pane.width + SPACE.across) / (WIDTH * scale + SPACE.across));
  return room < 2 ? 1 : Math.min(room - (room % 2), Math.max(2, pane.sides));
}

/** The next percent up or down, or null at the end. */
export function zoomStep(scale: number, view: ReportsView, by: 1 | -1): number | null {
  const steps: readonly number[] = VIEWS[view].steps;
  const percent = scale * 100;
  const next = by > 0 ? steps.find(step => step > percent + 0.5) : steps.filter(step => step < percent - 0.5).at(-1);
  return next ?? null;
}
