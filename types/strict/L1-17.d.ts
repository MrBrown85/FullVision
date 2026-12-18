// Shapes shared by the files of strict-labels batch L1-17. Types only: nothing here runs.

import type { WcBoxesMoreEnv, WcBtn, WcFact, WcLine, WcMine, WcSayData } from './L0-08.js';

/** A side of the report as ReportResponse.dock finds it and leaves it: the response's slip is pinned on one. */
export interface DockSide extends ROSide {
  from?: number;
  pinned?: { h: number; id?: string; size?: string; y?: number } | null;
}

/** The part's options the Parent / Guardian Response reads (report-response.js). */
export interface ResponseOptions {
  lines?: unknown;
  name?: unknown;
  cut?: unknown;
  due?: unknown;
  place?: unknown;
}

/** What report-blocks.js hands the response to print with. */
export interface ResponseHelpers {
  wording: ReportWording;
  say(s: string): string;
  intro(text: string, student: FvStudent): string;
  today: string;
}

/** What rank (teacher/student-comps.ts) reads of a competency: its level, scores, whether it has enough and its level as shown. */
export interface RankedComp {
  v: number;
  n: number;
  enough: boolean;
  text: string;
}

/** One competency's bar on the student Overview (built in teacher/page-student.ts). */
export interface CompBar extends RankedComp {
  id: string;
  name: string;
  lv: number;
  word: string;
  trend: string;
  dir: string;
  aids: string[];
  pieces: number;
}

/** One slice of the levels split: the level, how many competencies, its name. */
export interface CompSplit {
  lv: number;
  n: number;
  name: string;
}

/** The model the Your Competencies card is drawn from. */
export interface CompsModel {
  compFilter?: unknown;
  comps: { items: CompBar[]; counts: CompSplit[]; scored: number; total: number };
}

/** One answer a student gave, as the Voice card reads it (its text is under v). */
export interface VoiceItem {
  q?: unknown;
  v?: { text?: unknown } | null;
}

/** What the Voice card reads of a student's facts (CommentBank.facts). */
export interface VoiceFacts {
  voice: {
    goalStatus?: string;
    profile?: { about?: Record<string, VoiceItem>; checkin?: Record<string, VoiceItem> } | null;
  };
}

/** A row of the Voice card. */
export interface VoiceRow {
  label: string;
  text: string;
  empty?: string;
  quote?: boolean;
  priv?: boolean;
}

/* ── Write Comments (teacher/report-wc-*.js) ── */

/** What the boxes (report-wc-boxes.js) read of the env that ReportWcEnv builds for the student on screen. */
export interface WcBoxesEnv extends WcBoxesMoreEnv {
  ctx: CbCtx;
  habitValue(key: string): number;
  habitRatings: Record<string, number>;
  habitsText: string;
  required(row: QnRow): boolean;
  isBest(row: QnRow): boolean;
  usage: Record<string, number>;
  f: CbFacts;
  picks: CbPicks;
  gradeText: string;
  gradeNote: string;
  path?: string | null;
  close?: { letter: string } | null;
  bestOrder: CbWork[];
  piecesAll: boolean;
  pieceMark(w: CbWork): string;
  comps: CbComp[];
  open?: boolean;
  upFrom(c: CbComp): string;
  compOf(row: QnRow): CbComp | null | undefined;
  strongest: CbComp | null | undefined;
  q?: unknown;
  requiredHtml(key: string): string;
  attention(x: WcMine): boolean;
  openOf(key: string): boolean;
  first: string;
  fitCount(part: string): number;
  canSay(data: WcSayData): boolean;
}

/** A fact row as the page draws it: what a box adds to the defaults of ReportWcBoxes.fact. */
export interface WcFactDrawn extends WcFact {
  writeBox?: string;
  html: string;
  look: string;
  sayData?: (WcSayData & Record<string, unknown>) | null;
  sw?: { on?: boolean; locked?: boolean; disabled?: boolean };
  cover?: string[];
  extra: WcButtonDrawn[];
  subs: { name: string; chip: string; aid: string }[];
  lines: WcLineDrawn[];
  loose?: WcLineDrawn;
}

/** One other wording of a sentence. */
export interface WcWay {
  id: string;
  text: string;
  used?: string;
  usedTip?: string;
}

/** A line as the page draws it. */
export interface WcLineDrawn extends WcLine {
  yours?: boolean;
  last?: boolean;
  fixed?: string;
  hasWays?: boolean;
  waysOpen?: boolean;
  earlier?: boolean;
  classLine?: boolean;
  inBank?: boolean;
  added?: boolean;
  claim?: boolean;
  own?: string;
  claimHtml?: string;
  pronounNote?: string;
  ways?: WcWay[];
}

/** A button of a box as the page draws it (a link when it has an address). */
export interface WcButtonDrawn extends WcBtn {
  href?: string;
  title?: string;
}

/** One box as ReportWcBoxes.build lists it and ReportWcDraw draws it. */
export interface WcDrawBox {
  key: string;
  label: string;
  tint: string;
  icon: string;
  head: string;
  only: string;
  said: number;
  open: boolean;
  float: boolean;
  facts: WcFactDrawn[];
  top: WcLineDrawn[];
  foot: unknown[];
  required: string;
  writable: boolean;
  browse: { part: string; label: string } | null;
}

/** What the page asks of ReportWcDraw's host. */
export interface WcDrawHost {
  habitSlider(key: string): string;
  attFields(f: WcFactDrawn, box: WcDrawBox): string;
  obsHtml(): string;
}

/** The comment's facts with the count of work not handed in always present (the main file's facts). */
export type WcCardFacts = QnFacts & { notHandedIn: { count: number } };

/** What the pieces beside the boxes (report-wc-card.js) ask of the main file. */
export interface WcCardRq {
  cid(): string;
  termId(): string;
  facts(st: FvStudent): WcCardFacts;
  habitValue(key: string): number;
  attendanceNoteHtml(att: QnAttendance): string;
  earlierReports(cid: string, sid: string, termId: string): string[];
  commentTab(): string;
  reportLabel(termId: string): string;
  shownText(rating: QnRating | null): string;
  staleFor(cid: string, student: FvStudent): QnStale | null;
  staleHtml(cid: string, student: FvStudent, rating: QnRating, stale: QnStale): string;
  rowsFor(student: FvStudent, f: QnFacts): QnRow[];
  plainComment(stored: string | null | undefined): string;
  shortDay(iso: string | undefined): string;
  pronounNoticeHtml(rating: QnRating | null, f: QnFacts): string;
  basisHtml(cid: string, student: FvStudent, f: QnFacts): string;
  warnHtml(cid: string, student: FvStudent, text: string): string;
  noDraftHtml(student: FvStudent, f: QnFacts): string;
  emptyHtml(cid: string, student: FvStudent, text: string): string;
  countHtml(cid: string, text: string): string;
  copyIcon: string;
  habitsOf(cid: string, student: FvStudent, f: QnFacts): Record<string, number>;
  habitKept(student: FvStudent): boolean;
  habitNoteText(sentence: string, pron: QnPronouns, nh: { count: number }): string;
}

/** What the Teacher Comment card's notes show: a line and its buttons. */
export interface WcNote {
  text: string;
  buttons: { label: string; act: string; data: Record<string, unknown> }[];
}

/** An approved comment that no longer matches, as the card's note reads it (staleFor). */
export interface WcStaleNote {
  changes: { kind: string; key?: string }[];
  moved?: boolean;
  pieces?: unknown[];
  renamed?: unknown;
}

/** The part of the page's state that ReportWcDraw reads: the box being written in, if any. */
export interface WcDrawUi {
  write?: { box: string; text: string } | null;
}

/** What the main file keeps of the Teacher Comment card (ReportWcCard.parts). */
export type WcCommentParts = ReturnType<typeof ReportWcCard.parts>;

/** The state of the Print Sticker Sheets screen (teacher/scan-labels.ts). */
export interface ScanLabelsState {
  cid: string;
  overlay: HTMLElement;
  page: HTMLElement;
  opener: Element | null;
  students: FvStudent[];
  codes: Record<string, string>;
  loaded: boolean;
  busy: boolean;
  refused: string;
  msg: string;
  printOn: string;
  sheetsFor: string;
  chosen: Record<string, boolean>;
  at: number;
  renewed: string;
  unbind: null | (() => void);
}
