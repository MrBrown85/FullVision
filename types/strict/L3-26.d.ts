// Shapes shared by the files of strict-labels batch L3-26. Types only: nothing here runs.

import type { WcCardRq } from './L1-17.js';
import type { WcClassRq } from './L2-24.js';
import type { WcLine, WcMine, WcMissingPiece } from './L0-08.js';
import type { VoiceFacts, VoiceRow } from './L1-17.js';

/** What teacher/report-questionnaire.js hands ReportWcHost.make: its own functions the Write Comments page works with. */
export interface WcHostRq {
  cid(): string;
  termId(): string;
  current(): FvStudent;
  facts(student: FvStudent, fresh?: boolean): QnFacts;
  box(): HTMLTextAreaElement | null;
  fitBox(): void;
  rowsFor(student: FvStudent, f: QnFacts): QnRow[];
  ctx(cid: string, student: FvStudent, f: QnFacts): CbCtx;
  picks(cid: string, student: FvStudent, f: QnFacts, termId?: string): CbPicks;
  usage(cid: string, student: FvStudent): Record<string, number>;
  lastTermIds(cid: string, sid: string, termId: string): string[];
  alternatives(
    row: QnRow,
    ctx: QnCtx,
    usage: Record<string, number>,
    taken: Record<string, boolean>,
    bank?: QnBank | null,
    limit?: number,
  ): QnSentence[];
  rowFromSentence(s: QnSentence, ctx: QnCtx, step?: string | null, first?: boolean): QnBankRow;
  insertRow(rows: QnRow[], row: QnRow, at: number): QnRow[];
  typedRow(text: string, n?: number): QnRow;
  classRow(step: string, t: string): QnRow;
  isBest(row: QnRow | null): boolean;
  isRequired(step: string, path: string | null): boolean;
  justAdded(row: QnRow): boolean;
  markAdded(st: FvStudent, row: QnRow): void;
  closeNext(f: QnFacts, rows: QnRow[]): { letter: string; min: number; gap: number } | null;
  addClose(st: FvStudent): void;
  pieceMark(f: QnFacts, w: QnWork): string;
  pieces(c: QnComp): string;
  glanceChange(cid: string, f: QnFacts, c: QnComp): string;
  glanceRows(f: QnFacts): { comps: QnComp[]; strongest: CbComp; next: CbComp | null; change: QnComp | null };
  habitValue(key: string): number;
  voiceRows(f: VoiceFacts): VoiceRow[];
  wordsAnswers(f: QnFacts): QnWordsAnswer[];
  wordsSentence(student: FvStudent, answer: QnWordsAnswer, frame: number | undefined): string;
  wordsRow(student: FvStudent, answer: QnWordsAnswer, frame: number | undefined): QnRow;
  studentObs(cid: string, sid: string): unknown[];
  missingAndLate(cid: string, sid: string): WcMissingPiece[];
  PARTS: QnPart[];
  fitCount(part: QnPart, ctx: QnCtx): number;
  sentencesOf(text: string): string[];
  headerGrade(cid: string, sid: string, f: QnFacts, termId: string): { big: string; small?: string };
  first(student: FvStudent): string;
  own(): QnOwn | null;
  ownBoxHtml(st: FvStudent): string;
  pronounNote(row: QnRow | null, check: QnPronounCheck): boolean;
  pronounCheckFor(student: FvStudent, f: QnFacts): QnPronounCheck;
  claimChanges(st: FvStudent): QnClaim[];
  claimHtml(c: QnClaim): string;
  setRows(st: FvStudent, rows: QnRow[], ordered?: boolean): void;
  saveNow(): void;
  saveNarrative(): void;
  writeRows(st: FvStudent, given?: string): void;
  snapshot(st: FvStudent): QnSnapshot;
  undoToast(st: FvStudent, message: string, snap: QnSnapshot | null): void;
  restore(st: FvStudent, snap: QnSnapshot): void;
  repick(st: FvStudent, i: number, patch: QnRating): void;
  bankById(id: string): QnSentence | undefined;
  applyEdit(st: FvStudent, orig: string, next: string): void;
  alignNow(strict?: boolean): void;
  openBrowse(part: string | undefined, gap?: number | string | null): void;
  courseName(cid: string): string;
  habitsOf(cid: string, student: FvStudent, f: QnFacts): Record<string, number>;
  supportMenu(): boolean;
  langMenu(): boolean;
  lineEdit(): string | null;
  supportMenuHtml(cid: string, student: FvStudent, f: QnFacts, choice: unknown): string;
  langMenuHtml(cid: string, student: FvStudent, f: QnFacts, choice: unknown): string;
  previewSteps(cid: string, student: FvStudent, f: QnFacts): Record<string, string>;
  meetingRowAt(rows: QnRow[], path: string | null): number;
  requiredRowHtml(
    cid: string,
    student: FvStudent,
    f: QnFacts,
    p: QnRequiredPart,
    path: string | null,
    i: number | null | undefined,
    handle: string | undefined,
  ): string;
  attendanceNoteHtml(att: QnAttendance): string;
  earlierReports(cid: string, sid: string, termId: string): string[];
  commentTab(): string;
  reportLabel(termId: string): string;
  shownText(rating: QnRating | null): string;
  staleFor(cid: string, student: FvStudent, termId?: string): QnStale | null;
  staleHtml(cid: string, student: FvStudent, rating: QnRating, stale: QnStale): string;
  shortDay(iso: string | undefined): string;
  plainComment(stored: string | null | undefined): string;
  pronounNoticeHtml(rating: QnRating | null, f: QnFacts): string;
  basisHtml(cid: string, student: FvStudent, f: QnFacts): string;
  warnHtml(cid: string, student: FvStudent, text: string): string;
  noDraftHtml(student: FvStudent, f: QnFacts): string;
  emptyHtml(cid: string, student: FvStudent, text: string): string;
  countHtml(cid: string, text: string): string;
  copyIcon: string;
  habitKept(student: FvStudent): boolean;
  habitNoteText(sentence: string, pron: QnPronouns, nh: { count?: number }): string;
  scoreKey(): string;
  sharedStepHtml(cid: string): string;
  keepHabitNote(st: FvStudent): void;
  setNeedsLook(on: boolean): void;
}

/** What ReportWcHost.make builds: the host the Write Comments modules (ReportWc and the files it configures) are given. */
export interface WcHost {
  cid(): string;
  current(): FvStudent;
  facts(student: FvStudent, fresh?: boolean): QnFacts;
  box(): HTMLTextAreaElement | null;
  fitBox(): void;
  rows(student: FvStudent, f: QnFacts): QnRow[];
  isBest(row: QnRow | null): boolean;
  isRequired(step: string, path: string | null): boolean;
  justAdded(row: QnRow): boolean;
  rowFromSentence(s: QnSentence, ctx: QnCtx, step?: string | null, first?: boolean): QnBankRow;
  insertRow(rows: QnRow[], row: QnRow, at: number): QnRow[];
  typedRow(text: string, n?: number): QnRow;
  snapshot(st: FvStudent): QnSnapshot;
  restore(st: FvStudent, snap: QnSnapshot): void;
  undoToast(st: FvStudent, message: string, snap: QnSnapshot | null): void;
  moveRows(st: FvStudent, rows: QnRow[]): void;
  saveNarrative(): void;
  openBrowse(part: string | undefined, gap?: number | string | null): void;
  claimHtml(c: QnClaim): string;
  pieces(c: QnComp): string;
  glanceChange(cid: string, f: QnFacts, c: QnComp): string;
  glanceRows(f: QnFacts): { comps: QnComp[]; strongest: CbComp; next: CbComp | null; change: QnComp | null };
  habitValue(key: string): number;
  voiceRows(f: VoiceFacts): VoiceRow[];
  wordsAnswers(f: QnFacts): QnWordsAnswer[];
  wordsSentence(student: FvStudent, answer: QnWordsAnswer, frame: number | undefined): string;
  wordsRow(student: FvStudent, answer: QnWordsAnswer, frame?: number): QnRow;
  addClose(st: FvStudent): void;
  meetingRowAt(rows: QnRow[], path: string | null): number;
  first(student: FvStudent): string;
  closeNext(f: QnFacts, rows: QnRow[]): { letter: string; min: number; gap: number } | null;
  pieceMark(f: QnFacts, w: QnWork): string;
  ctx(st: FvStudent, f: QnFacts): CbCtx;
  alternatives(
    row: QnRow,
    ctx: QnCtx,
    usage: Record<string, number>,
    taken: Record<string, boolean>,
    n?: number,
  ): QnSentence[];
  picks(st: FvStudent, f: QnFacts): CbPicks;
  usageMap(st: FvStudent): Record<string, number>;
  lastIds(st?: FvStudent): string[];
  claims(st: FvStudent): QnClaim[];
  ownBox(ri: number): string;
  pronounNote(row: QnRow | null, ri: number): string;
  gradeText(st: FvStudent, f: QnFacts): string;
  gradeNote(st: FvStudent, f: QnFacts): string;
  habitsStored(st: FvStudent): Record<string, number>;
  attendance(st: FvStudent): QnAttendance;
  studentObs(st: FvStudent): unknown[];
  missingAndLate(st: FvStudent): WcMissingPiece[];
  fitCount(partId: string, ctx: QnCtx): number;
  factsKey(): string;
  sentenceCount(t: string): number;
  nothingFits(): void;
  savePick(patch: QnRating): void;
  setRows(st: FvStudent, rows: QnRow[], mark?: QnRow | null, toast?: string): void;
  putRows(st: FvStudent, rows: QnRow[]): void;
  pickPiece(st: FvStudent, ri: number, aid: string): void;
  useWording(st: FvStudent, ri: number, id: string, ctx: QnCtx): void;
  applyEdit(st: FvStudent, orig: string, next: string): void;
  alignNow(): void;
  classLineRow(st: FvStudent, f: QnFacts, kind: string): QnRow | null;
  headerHtml(st: FvStudent, f: CbFacts, q?: string): string;
  habitSlider(key: string): string;
  attFields(): string;
  obsHtml(): string;
  commentParts(
    cid: string,
    st: FvStudent,
    f: QnFacts,
  ): ReturnType<typeof import('../../teacher/report-wc-card.js').ReportWcCard.parts>;
  habitNote(
    st: FvStudent,
    rows: QnRow[],
  ): ReturnType<typeof import('../../teacher/report-wc-card.js').ReportWcCard.habitNote>;
  keepHabitNote(): void;
  classFacts(
    st: FvStudent,
    f: CbFacts,
    mine: WcMine[],
    line: (x: WcMine) => WcLine,
  ): ReturnType<typeof import('../../teacher/report-wc-class.js').ReportWcClass.facts>;
  requiredHtml(st: FvStudent, f: CbFacts, rows: QnRow[], path: string | null | undefined, key: string): string;
}

/** The handover as the pieces beside the boxes read it: the card's and the class lines' views of it, and the host's own. The main file's facts always count the work not handed in (WcCardFacts). */
export type WcPiecesRq = WcHostRq & WcCardRq & WcClassRq;

/** What ReportWc keeps of the page, as ReportWcAct reads and sets it: the box being written in, the typing state and the place of the caret. */
export interface WcActUi {
  ways: number | null;
  write: { box: string; text: string } | null;
  typing: boolean;
  caret: number | null;
  snap: QnSnapshot | null;
  pick: string;
}
