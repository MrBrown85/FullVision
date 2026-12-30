// Shapes shared by the files of strict-labels batch L2-24. Types only: nothing here runs.

import type { WcFact, WcLine, WcMine } from './L0-08.js';
import type { WcBoxesEnv, WcFactDrawn, WcWay } from './L1-17.js';

/** The part of the main file's handover that report-wc-class.js reads (teacher/report-questionnaire.ts through the host). */
export interface WcClassRq {
  cid(): string;
  courseName(cid: string): string;
  habitsOf(cid: string, st: FvStudent, f: CbFacts): Record<string, number>;
  supportMenu(): boolean;
  supportMenuHtml(cid: string, st: FvStudent, f: CbFacts, choice: unknown): string;
  langMenu(): boolean;
  langMenuHtml(cid: string, st: FvStudent, f: CbFacts, choice: unknown): string;
  first(st: FvStudent): string;
  lineEdit(): string | null;
  sharedStepHtml(cid: string): string;
  ctx(cid: string, st: FvStudent, f: CbFacts): CbCtx;
  previewSteps(cid: string, st: FvStudent, f: CbFacts): Record<string, string>;
  meetingRowAt(rows: QnRow[], path: string): number;
  requiredRowHtml(
    cid: string,
    st: FvStudent,
    f: CbFacts,
    part: Record<string, unknown>,
    path: string,
    at: number,
    extra: string,
  ): string;
}
