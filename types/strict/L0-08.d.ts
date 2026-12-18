// Shapes of the Write Comments boxes (teacher/report-wc-boxes-more.ts), strict batch L0-08. Types only.

/** A button of a fact row (ReportWcBoxes.btn). */
/** A footer link to another page: it has an address and no action. */
export interface WcLink {
  label: string;
  href: string;
  title?: string;
  act?: undefined;
  data?: undefined;
  on?: undefined;
}

export interface WcBtn {
  label: string;
  act: string;
  data: Record<string, unknown>;
  on: boolean;
}

/** One row of the comment as a line in its box (ReportWcEnv lineOf); `move` is set by markMovable. */
export interface WcLine {
  ri: number;
  rk: string;
  box?: string;
  text?: unknown;
  move?: boolean;
  [field: string]: unknown;
}

/** A row of the comment sitting in a box. */
export interface WcMine {
  ri: number;
  row: QnRow;
}

/** What Say This writes: the box, the fact it rests on, and the piece or skill it names. */
export interface WcSayData {
  box: string;
  fact: string;
  aid?: string;
  comp?: string;
}

/** A fact row of a box (ReportWcBoxes.fact): the defaults and what a box adds. */
export interface WcFact {
  id: string;
  tag?: string;
  tagTint?: string;
  name?: string;
  quote?: string;
  up?: string;
  chip?: string;
  bar?: number | null;
  val?: string;
  say?: string;
  sayLabel?: string;
  sayData?: WcSayData | null;
  extra?: WcBtn[];
  lines: WcLine[];
  subs?: { name: string; chip: string; aid: string }[];
  slider?: string;
  html?: string;
  look?: string;
  tip?: string;
  loose?: WcLine;
}

/** What a box hands the page: its facts, its closed line and its loose lines. */
export interface WcBoxModel {
  facts: WcFact[];
  head: string;
  foot: (WcBtn | WcLink)[];
  top: WcLine[];
  only?: string;
}

/** One answer of the student's own words (ReportWcEnv voiceFacts). */
export interface WcVoiceAnswer {
  key: string;
  label: string;
  text?: string;
  empty?: string;
  priv?: boolean;
  say?: string;
}

/** What a piece or part of the missing list holds (the host's missingAndLate). */
export interface WcMissingPiece {
  id: string;
  title?: string;
  missing?: boolean;
}

/** The parts of ReportWcEnv's env that the boxes in report-wc-boxes-more.js read. */
export interface WcBoxesMoreEnv {
  cid: string;
  rows: QnRow[];
  line: (x: WcMine) => WcLine;
  attCount: string;
  attHead: string;
  attEntered: boolean;
  voice: WcVoiceAnswer[];
  voiceHead: string;
  obsList: unknown[];
  missing: WcMissingPiece[];
  recordTotal: number;
  seeMissing: boolean;
  habitsLow: { key: string; name: string; word: string }[];
  nextComps: QnComp[];
  pieces: (c: QnComp) => string;
  barOf: (level: number) => number;
  nextHead: (mine: WcMine[]) => string;
  nextDefault: string;
  classFacts: (mine: WcMine[]) => WcFact[];
}
