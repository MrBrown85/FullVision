/* Shapes shared by Add Work's staging files (teacher/add-work-stage.js, add-work-targets.js,
   add-work-split-model.js) and the phone's split-scan-model.js. */

/** A page of staged work: PhotoShrink's page, renamed page-N.jpg once placed. */
export interface WorkPage {
  blob?: Blob;
  thumb?: Blob;
  name?: string;
  page?: number;
  pages?: number;
}

/** One file's pages on a student's row. */
export interface StagedPiece {
  id: string;
  from?: string;
  pages: WorkPage[];
}

/** A student's row in the staging model. choice is null when none is made. */
export interface StagedRow {
  sid: string;
  had: string;
  pieces: StagedPiece[];
  choice: string | null | undefined;
  onPaper: boolean;
  note: string;
}

/** One student's write: their pages added to what is in, or replacing it. */
export interface StageWriteStudent {
  kind: 'add' | 'replace';
  sid: string;
  pages: WorkPage[];
  pieces: string[];
  mode?: string;
}

/** The write that marks students Handed in on Paper. */
export interface StageWritePaper {
  kind: 'paper';
  sids: string[];
}

export type StageWrite = StageWriteStudent | StageWritePaper;

/** What the data layer answers to one write. */
export interface StageAnswer {
  result?: string;
  submission?: { on_paper?: boolean } | null;
  submissions?: ({ enrollment_id?: string } | null)[];
  marked?: number;
}

/** The data layer's calls the run is handed. */
export interface StageApi {
  add(
    sid: string,
    pages: WorkPage[],
    mode?: string,
  ): Promise<StageAnswer | null | undefined> | StageAnswer | null | undefined;
  replace(sid: string, pages: WorkPage[]): Promise<StageAnswer | null | undefined> | StageAnswer | null | undefined;
  paper(sids: string[]): Promise<StageAnswer | null | undefined> | StageAnswer | null | undefined;
}

/** What placing a piece answers. */
export type StagePlaced =
  | { ok: true; piece: StagedPiece; moved?: undefined; reason?: undefined }
  | { ok: false; reason: string; piece?: undefined; moved?: undefined };

/** What moving pieces answers. */
export type StageMoved =
  | { ok: true; moved: StagedPiece[]; piece?: undefined; reason?: undefined }
  | { ok: false; reason: string; piece?: undefined; moved?: undefined };

/** What the run is asked to do about its page. */
export interface StageRunOpts {
  alive?: () => boolean;
  release?: (pieces: StagedPiece[]) => void;
  progress?: (done: number, total: number) => void;
}

/** What the run answers. */
export interface StageRunOut {
  added: number;
  paper: number;
  stopped: string | null;
  said: string;
  closed: boolean;
  total: number;
}

/** A student the staging model is built from. */
export interface StageListed {
  id: string;
  had?: string;
}

/** A class and assessment as a target takes them. */
export interface TargetGiven {
  cid: string;
  aid: string;
  a?: FvAssessment | null;
  name?: string;
  list?: FvStudent[];
  subs?: Record<string, AwcSubmission | null>;
}

/** What a sticker read on a piece's first page says. */
export interface ScanSticker {
  sid?: string;
  why?: string;
  code?: string;
  also: number[];
}

/** The split model's own state: names, stickers and options, kept against page numbers. */
export interface ScanState {
  per: number;
  leaveOut: boolean;
  order: string;
  pins: Record<number, string>;
  stickers: Record<number, ScanSticker>;
  inside: Record<number, string>;
  read: Record<number, boolean>;
  stickersOn: boolean;
}

/** A run of pages from one cut to the next. */
export interface ScanRun {
  from: number;
  to: number;
  kept: number[];
}

/** A page given to the split model: PhotoShrink's page, and whether it looks blank. */
export interface ScanGiven {
  page: ScanPageFile;
  blank?: boolean;
}

/** The calls the run makes on the staging model. */
export interface StageRunTarget {
  writes(): StageWrite[];
  takeOff(sid: string, pid?: string): StagedPiece[];
  setHad(sid: string, had: string, choice?: string | null): void;
  note(sid: string, text: unknown): void;
  drop(sid: string): StagedPiece[];
  setOnPaper(sid: string, on: boolean): unknown;
}

/** A target as the run takes it: its class's name and its staging model. */
export interface RunTarget {
  name: string;
  stage: StageRunTarget;
}

/** The set of targets as the run takes it. */
export interface RunSet {
  targets(): RunTarget[];
  classes(): RunTarget[];
}

/** The calls that give one target's data-layer calls; a method type, so a caller may take a narrower target. */
export type RunApiFor = { bivarianceHack(t: RunTarget): StageApi }['bivarianceHack'];

/** PhotoShrink's page, as the split model renames and numbers it. */
export interface ScanPageFile extends AwsPage {
  page?: number;
  pages?: number;
}
