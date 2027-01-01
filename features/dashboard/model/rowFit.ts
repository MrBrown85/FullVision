// How the Dashboard's middle row fits the screen (docs/DECISIONS.md, "The Dashboard row fits the screen"). Lengths in,
// lengths out, in pixels. They are multiples of 4 where they can be.

const TILE_Y = 16;
const GAP = 12;
const HEAD = 32;
const LINE = 40;
const BAND = 24;
const TITLE = 32;
const STRIP = 56;
const ROW_MIN = 420;
const QUIET = 64;
const PAGE_MIN = 112;
const PAGE_MAX = 208;
const PAGE_MAX_ONE = 420;
const ROW_GAP = 24;
const STACK_MIN = 100;
const STACK_MAX = 220;
const STACK_MAX_ONE = 320;
/** Return under a pile, 8 px below its title, and the tile's own border, which would cut the button's. */
const RETURN_EXTRA = 44;
/** Room across the Bulletins for notes. Under it they are rows. */
export const NOTES_FROM = 580;

const by4 = (length: number): number => Math.trunc(length / 4) * 4;
const within = (length: number, least: number, most: number): number => Math.max(least, Math.min(most, length));

/** What Bulletins is: not there, one strip with nothing posted, rows, or notes. */
export type BulletinsShape = 'none' | 'strip' | 'rows' | 'notes';
/** What the Inbox is: stacks to size, one quiet line, or anything that takes the room it is given. */
export type InboxShape = 'stacks' | 'quiet' | 'fill';

export interface StacksIn {
  /** The tile's height, and the room across its inside. */
  readonly share: number;
  readonly across: number;
  /** Stacks to grade, piles to return and cards for groups. */
  readonly units: number;
  readonly upcoming: number;
  readonly questions: number;
  readonly hasReturn: boolean;
}

export interface StacksFit {
  /** Question lines shown. */
  readonly lines: number;
  readonly pageHeight: number;
  readonly cardWidth: number;
  readonly gap: number;
  /** Cards that fit, and how many of them are Coming Up. */
  readonly places: number;
  readonly columns: number;
  readonly upcoming: number;
  /** The tile's height with all of that in it. */
  readonly height: number;
}

/** The question lines and what is under them. */
function questionsHeight(lines: number, questions: number): number {
  if (!questions) return 0;
  if (!lines) return 32;
  return 12 + lines * LINE + (lines - 1) * 8 + (questions > lines ? 32 : 0);
}

/** Two while the stacks keep a page of 112 px, one while they keep 88, else none. */
export function questionLines(room: number, questions: number): number {
  const most = Math.min(questions, 2);
  if (most === 2 && room - questionsHeight(2, questions) >= PAGE_MIN) return 2;
  return most && room - questionsHeight(1, questions) >= 88 ? 1 : 0;
}

interface Layout {
  readonly page: number;
  readonly steady: number;
  readonly columns: number;
  readonly rows: number;
}

/** Each count of rows is tried at the largest page that shows every stack. Showing them all beats a bigger page with some
 * left out; with some left out, the biggest page. */
function layoutFor(
  room: number,
  units: number,
  columnsAt: (page: number) => Pick<Layout, 'steady' | 'columns'>,
): Layout {
  let all: Layout | null = null;
  let biggest: Layout | null = null;
  for (let rows = 1; rows <= 6; rows += 1) {
    const top = Math.min(PAGE_MAX_ONE, by4((room - (rows - 1) * (ROW_GAP + 8 + TITLE)) / rows));
    const least = rows === 1 ? PAGE_MIN : 120;
    if (top < least) break;
    const capped = Math.min(top, PAGE_MAX);
    if (!biggest || capped > biggest.page) biggest = { page: capped, ...columnsAt(capped), rows };
    for (let page = top; page >= least; page -= 4) {
      const across = columnsAt(page);
      if (rows * across.columns < units) continue;
      if (!all || page > all.page) all = { page, ...across, rows };
      break;
    }
  }
  const best = all ?? biggest ?? { page: PAGE_MIN, ...columnsAt(PAGE_MIN), rows: 1 };
  return { ...best, rows: Math.max(1, Math.min(best.rows, Math.ceil(units / best.columns))) };
}

export function fitStacks({ share, across, units, upcoming, questions, hasReturn }: StacksIn): StacksFit {
  const fixed = TILE_Y + HEAD + BAND + 8 + TITLE + TILE_Y + (hasReturn ? RETURN_EXTRA : 0);
  const lines = questionLines(share - fixed, questions);
  const asked = questionsHeight(lines, questions);
  const gap = across < 720 ? 16 : 24;
  const { page, steady, columns, rows } = layoutFor(share - fixed - asked, units, height => {
    const width = within(Math.round(height * 0.76), STACK_MIN, height > PAGE_MAX ? STACK_MAX_ONE : STACK_MAX);
    return { steady: width, columns: Math.max(1, Math.floor((across + gap) / (width + gap))) };
  });
  const coming = units < columns ? Math.min(columns - units, upcoming) : 0;
  const divider = coming ? gap + 1 : 0;
  // Enough to fill the row share it, 1 px short, so rounding wraps none. Fewer keep the steady width.
  const shared = Math.trunc(((across - 1 - (columns - 1) * gap - divider) / columns) * 100) / 100;
  return {
    lines,
    pageHeight: page,
    cardWidth: units + coming >= columns ? shared : steady,
    gap,
    places: columns * rows,
    columns,
    upcoming: coming,
    height: fixed + asked + page + (rows - 1) * (ROW_GAP + page + 8 + TITLE),
  };
}

/** Rows of Recent Assessments there is room for, over Coming Up's. */
export function recentRows(height: number, coming: number, hasHint: boolean): number {
  const comingHeight = coming ? 32 + coming * LINE : 0;
  return Math.max(1, Math.floor((height - TILE_Y * 2 - HEAD - (hasHint ? 32 : 0) - comingHeight) / LINE));
}

const WANTED: Readonly<Record<BulletinsShape, { readonly most: number; readonly least: number }>> = {
  none: { most: 0, least: 0 },
  strip: { most: GAP + STRIP, least: GAP + STRIP },
  notes: { most: GAP + 236, least: GAP + 164 },
  rows: { most: GAP + 240, least: GAP + 200 },
};

export interface RowIn {
  readonly windowHeight: number;
  /** Where the row starts, from the top of the window. */
  readonly top: number;
  readonly bulletins: BulletinsShape;
  readonly inbox: InboxShape;
  readonly stacks: Omit<StacksIn, 'share'>;
}

export interface RowFit {
  readonly height: number;
  readonly inboxHeight: number;
  readonly bulletinsHeight: number;
  /** With stacks to size. */
  readonly stacks: StacksFit | null;
}

/** The row fills the window, so the Students bar starts below the first view, and is never under 420 px. Stacks are never
 * shrunk past a page of 112 px: on a short screen the row runs past its foot. */
export function fitRow({ windowHeight, top, bulletins, inbox, stacks: holds }: RowIn): RowFit {
  const screen = Math.max(ROW_MIN, Math.round(windowHeight - top - GAP));
  const { most, least } = WANTED[bulletins];
  const part = by4((screen - GAP) * (holds.questions ? 0.7 : 0.6));
  const hasNotes = bulletins === 'notes' || bulletins === 'rows';
  const share = hasNotes ? Math.min(Math.max(part, screen - most), screen - least) : screen - least;
  const stacks = inbox === 'stacks' ? fitStacks({ ...holds, share }) : null;
  const wanted = stacks?.height ?? (inbox === 'quiet' ? QUIET : share);
  const height = stacks ? Math.max(screen, wanted + least) : screen;
  const inboxHeight = hasNotes ? Math.min(wanted, height - least) : height - least;
  return { height, inboxHeight, bulletinsHeight: bulletins === 'none' ? 0 : height - GAP - inboxHeight, stacks };
}

/** Notes across the Bulletins: 240 px or more each, 16 px apart. */
export const noteColumns = (across: number): number => Math.max(1, Math.floor((across + 16) / 256));
/** A note's height, before a long message makes the row of them taller, and the most it can be. */
export const noteHeights = (tile: number) => ({ usual: by4(Math.min(tile - 76, 168)), most: by4(tile - 76) });
