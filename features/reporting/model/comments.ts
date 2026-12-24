// What Write Comments says of the comments saved: beside each name, in its bar and on the comment's card.
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import { LABELS } from './labels.ts';

/** Where a student's comment stands, said under their name. */
export interface RosterNote {
  readonly words: string;
  /** Approved. */
  readonly isReady: boolean;
  /** Approved, and a sentence no longer holds. */
  readonly hasChanged: boolean;
}

/** `look`: the reason to look at it, '' for none. It is said before where the comment stands. */
export function noteOf({ isWritten, isApproved }: StudentComment, look = ''): RosterNote {
  if (isWritten === null) return { words: '', isReady: false, hasChanged: false };
  const stands = !isWritten ? 'No Comment' : isApproved ? '' : 'Needs Approval';
  const isReady = isApproved === true;
  return { words: look || stands, isReady, hasChanged: isReady && look === OUT_OF_DATE };
}

export const OUT_OF_DATE = 'Sentence Out of Date';

/** How many of the class are approved. */
export interface ReadyCount {
  readonly ready: number;
  readonly all: number;
  readonly isAll: boolean;
  /** "3 of 27 Ready" */
  readonly words: string;
}

export function readyOf(comments: readonly StudentComment[]): ReadyCount {
  const [ready, all] = [comments.filter(({ isApproved }) => isApproved).length, comments.length];
  const isAll = all > 0 && ready === all;
  return { ready, all, isAll, words: isAll ? `All ${all} Ready` : `${ready} of ${all} Ready` };
}

/** The comment on the card. 0 is this report's own, which no report is numbered. */
const THIS = 0;

interface CommentTab {
  /** The report, or 0 for the one worked on. */
  readonly id: string;
  readonly name: string;
  readonly tip: string;
}

export interface CommentOnCard {
  /** This report and the earlier ones with a comment. None when there is only this one. */
  readonly tabs: readonly CommentTab[];
  readonly chosen: string;
  /** "Report 1 · read only", '' on this report's own. */
  readonly earlier: string;
  /** "Approved Dec 9". An earlier report's says nothing of its approval. */
  readonly approved: string;
  /** The earlier comment's words. This report's own are its sentences. */
  readonly paragraphs: readonly string[];
}

const paragraphsOf = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map(each => each.trim())
    .filter(Boolean);

/** `tab`: the report whose comment is asked for. One the student has none in shows this report's own. */
export function cardOf(comment: StudentComment, reports: readonly Report[], tab: string): CommentOnCard {
  const nameOf = (report: number) => reports.find(({ number }) => number === report)?.name ?? `Report ${report}`;
  const own = { id: String(THIS), name: LABELS.thisReport, tip: LABELS.thisReportTip };
  const before = comment.earlier ?? [];
  const others = before.map(({ report }) => {
    const name = nameOf(report);
    return { id: String(report), name, tip: `The comment in ${name}. Read only.` };
  });
  const earlier = before.find(({ report }) => String(report) === tab);
  return {
    tabs: others.length ? [own, ...others] : [],
    chosen: earlier ? tab : own.id,
    earlier: earlier ? `${nameOf(earlier.report)} · read only` : '',
    approved: !earlier && comment.isApproved ? `Approved ${comment.approvedOn}`.trim() : '',
    paragraphs: earlier ? paragraphsOf(earlier.text) : [],
  };
}
