/* Properties the split files put on the open page's state (AwsState, types/batch14-shapes.d.ts). */
interface AwsState {
  setup?: import('./L1-10.js').SplitSetupNote | null;
}

/* Turn Every Page (teacher/add-work-split-turn.js): its progress, what it flipped, and the pages found upside down. */
interface AwsState {
  turnAll: { done: number; total: number } | null;
  allTurned: boolean;
  turnSaid: string;
  flips: Record<number, { was: AwsPage; made: AwsPage }>;
  upside: Record<number, AwsPage>;
}

/* Moving a page between pieces (teacher/add-work-split-move.js): the menu open on a page, the page being dragged, the card it is over. */
interface AwsState {
  pmenu: number | null;
  drag: { no: number } | null;
  over: HTMLElement | null;
}

/** What moving a page answers (AwsModel.move). */
interface AwsMoved {
  ok: boolean;
  reason: string;
  gone?: { at: number; sid: string } | null;
  unnamed?: string;
}

interface AwsModel {
  move(no: number, toAt: number, pos?: number | null): AwsMoved;
}

/* Reading stickers (teacher/add-work-split-stickers.js). */
interface AwsState {
  stk: import('./L1-10.js').SplitStickerRun | null;
}

interface AwsModel {
  setStickers(
    map: Record<number, import('./L0-05.js').ScanSticker>,
    inside: Record<number, string>,
    read: Record<number, boolean>,
  ): void;
  useSticker(at: number): boolean;
}

/* Two classes and a late paper (teacher/add-work-two-classes.js): what the staging model and the tray answer. */
interface AwcStage {
  addClass(given: AwcClassRead): unknown;
  holder(pid: string): import('./L1-10.js').AwcHeldBy | null;
  setFor(sid: string, pid: string, aid: string): { ok: boolean; reason?: string; piece?: AwcPiece };
  removeClass(): AwcPiece[];
  late(sid: string): import('./L1-10.js').AwcLate[];
}

interface AwcTray {
  again(place?: boolean): number;
  match(from: string | undefined): { kind: string; sid?: string };
  hold(from: string | undefined, pages: AwcPage[], m: unknown, more?: object): void;
}

interface AwcState {
  forCache: Record<string, FvAssessment[]>;
}
