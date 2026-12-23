// Report a Problem: when a report can go, and what goes with one. That is never about a class or a student.
import { sendReport } from '../../../data-api/report.ts';

const SENT = 'The report has been sent.';
const KEPT = 'The report is saved on this device and will be sent when the connection allows.';

/** The most letters the server keeps. */
export const LONGEST = 5000;

/** What goes with what was typed. */
export interface Attached {
  /** The page's name. */
  readonly page: string;
  /** '' when this copy of FullVision has none. */
  readonly version: string;
  /** On the Mac, the macOS version. */
  readonly browser: string;
}

export const canSend = (typed: string): boolean => typed.trim() !== '';

export const attachedWords = ({ page, version, browser }: Attached): string =>
  [`Page: ${page}`, `FullVision ${version}`.trim(), browser].join(' · ');

/** The whole report, to send some other way. */
export const wholeReport = (typed: string, attached: Attached): string =>
  `${typed.trim()}\n\n${attachedWords(attached)}`.trim();

/** Sends it, and answers with what to say. */
export async function report(typed: string, attached: Attached): Promise<string> {
  const { page, version, browser } = attached;
  const isSent = await sendReport({ page, message: typed.trim(), browser, appVersion: version });
  return isSent ? SENT : KEPT;
}

/** The Mac's sheet as the teacher types. */
interface ReportTyped {
  /** No longer than the server keeps, as the web's box sees to itself. */
  readonly typed: string;
  readonly canSend: boolean;
  readonly attached: string;
  readonly whole: string;
}

export const reportTyped = (typed: string, attached: Attached): ReportTyped => ({
  typed: typed.slice(0, LONGEST),
  canSend: canSend(typed),
  attached: attachedWords(attached),
  whole: wholeReport(typed, attached),
});
