// Report a Problem: its words, when a report can go, and what goes with one. That is never about a class or a student.
import { sendReport } from '../../../data-api/report.ts';

export const WORDS = {
  title: 'Report a Problem',
  describe: 'Describe the Problem',
  noNames: 'Do not include student names.',
  demo: 'Reports are sent from a signed-in account.',
  send: 'Send',
  sending: 'Sending',
  copy: 'Copy Text',
  copied: 'Copied',
  done: 'Done',
  sent: 'The report has been sent.',
  kept: 'The report is saved on this device and will be sent when the connection allows.',
} as const;

/** The most letters the server keeps. */
export const LONGEST = 5000;

/** What goes with what was typed. */
export interface Attached {
  /** The page's name. */
  readonly page: string;
  /** '' when this copy of FullVision has none. */
  readonly version: string;
  readonly browser: string;
}

export const canSend = (typed: string): boolean => typed.trim() !== '';

export const attachedWords = ({ page, version, browser }: Attached): string =>
  [`Page: ${page}`, `FullVision ${version}`.trim(), browser].join(' · ');

/** The whole report, to send some other way. */
export const wholeReport = (typed: string, attached: Attached): string =>
  `${typed.trim()}\n\n${attachedWords(attached)}`.trim();

/** Sends it, and answers with what to say. */
export async function report(typed: string, { page, version, browser }: Attached): Promise<string> {
  const isSent = await sendReport({ page, message: typed.trim(), browser, appVersion: version });
  return isSent ? WORDS.sent : WORDS.kept;
}
