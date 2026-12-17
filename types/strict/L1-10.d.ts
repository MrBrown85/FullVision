/* Shapes shared by batch L1-10 (Add Work's split files and the Assignments cards). */

/** The choices Set Up Like Last Time keeps in localStorage. */
export interface SplitSetupKept {
  cid: string;
  aid: string;
  per: number;
  leaveOut: boolean;
}

/** The usual start: Pages per Student and whether blank pages are left out. */
export interface SplitSetupFresh {
  per: number;
  leaveOut: boolean;
  order?: string;
}

/** Which of the two choices were set from last time. */
export interface SplitSetupSet {
  per?: number;
  leaveOut?: boolean;
}

/** What s.setup holds while a line says what was set. */
export interface SplitSetupNote {
  last: SplitSetupKept;
  fresh: SplitSetupFresh;
  set: SplitSetupSet;
}

/** One sticker code on this class's sheet (listScanLabels). */
export interface StickerLabel {
  enrollment_id: string;
  code: string;
  retired?: boolean;
}

/** What listScanLabels answers. */
export interface StickerListAnswer {
  refused?: boolean;
  error?: unknown;
  data?: { labels?: StickerLabel[] } | null;
}

/** What reading one page's sticker came to: its code, and the turn it was read at. */
export interface StickerRead {
  code: string;
  turn?: number;
  upsideDown?: boolean;
}

/** One piece as ScanLabelRead.resolve answers it. */
export interface StickerResolved {
  code?: string;
  sid?: string;
  why?: string;
}

/** The sticker reading's own state on the open page (s.stk). */
export interface SplitStickerRun {
  labels: StickerLabel[] | null;
  busy: number;
  done: number;
  total: number;
  got: Map<object, StickerRead | null>;
  flying: Map<object, boolean>;
  watch: { ctl: AbortController; timer: ReturnType<typeof setInterval> } | null;
}

/** The seams a test gives the sticker reading. */
export interface StickerSeams {
  list?: ((cid: string) => Promise<StickerListAnswer | null>) | null;
  read?: ((picture: object, signal?: AbortSignal) => Promise<StickerRead | null>) | null;
  lanes?: number | null;
}

/** A piece of a student's work for another assessment of their class (AwcStage.late). */
export interface AwcLate {
  t: AwcTarget & { key: string };
  piece: AwcPiece;
}

/** What AwcStage.holder finds: the piece, its student and its target. */
export interface AwcHeldBy {
  t: AwcTarget;
  sid: string;
  piece: AwcPiece;
}

/** What Add Work keeps for its two-classes switch (s.twoState). */
export interface TwoClassesState {
  line: string;
  reading: string;
  pick: string;
}

/** What PageAssignments hands to AssignCards (teacher/assign-cards.js). */
export interface AssignCardsHandover {
  _NOT_SCORED_ICON: string;
  _criterionState(
    cid: string,
    sid: string,
    aid: string,
    crit: FvCriterion,
  ): { level: number; mod: number; mixed: boolean };
  _quizOn(cid: string): boolean;
  pageState: AssignPageState;
  render(): void;
  _expandSegOn(): boolean[];
  _graderPickHtml(levelBtn: string, colour: number, level: number, mod: number, attrs: string, mixed?: boolean): string;
  _holdsGrades(cid: string): boolean;
}

/** What PageAssignments hands to AssignCardOpen (teacher/assign-card-open.js). */
export interface AssignCardOpenHandover {
  _afterCardsDrawn(root: HTMLElement): void;
  _hideAfTip(): void;
  _hideChipTip(): void;
  _scrollIntoViewIfNeeded(el: HTMLElement | null, opts: ScrollIntoViewOptions, soon?: boolean): void;
  _toolbarState(cid: string): Parameters<typeof import('../../teacher/assign-toolbar.js').AssignToolbar.syncMore>[0];
  pageState: AssignPageState;
  render(): void;
  _cardBodyHtml(
    cid: string,
    a: FvAssessment,
    focusSt: FvStudent | null | undefined,
    students: FvStudent[],
    scores: Record<string, FvScoreEntry[]>,
  ): string;
  _cardOpen(aid: string): boolean;
  _refreshCardCounts(cid: string, byId: Record<string, FvAssessment>, students: FvStudent[], shownIds: string[]): void;
}
