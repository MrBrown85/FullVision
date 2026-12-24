// What Write Comments says of the comments saved: beside each name, in its bar and on the comment's card.
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
import type { NothingToRead } from './empty.ts';
import { NO_COMMENT } from './empty.ts';
import { LABELS } from './labels.ts';

/** Where a student's comment stands, said under their name. */
export interface RosterNote {
  readonly words: '' | 'No Comment' | 'Needs Approval';
  /** Approved. */
  readonly isReady: boolean;
}

export function noteOf({ isWritten, isApproved }: StudentComment): RosterNote {
  if (isWritten === null) return { words: '', isReady: false };
  return { words: !isWritten ? 'No Comment' : isApproved ? '' : 'Needs Approval', isReady: isApproved === true };
}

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
  readonly paragraphs: readonly string[];
  /** This report's own words, to be copied. '' when there are none, or today's page must put the pronouns right first. */
  readonly copies: string;
  /** "1,032 characters" */
  readonly count: string;
  readonly mayHaveOldPronouns: boolean;
  /** Said when there is nothing to read. */
  readonly empty: NothingToRead | null;
}

const paragraphsOf = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map(each => each.trim())
    .filter(Boolean);

const countOf = ({ length }: string) =>
  `${length.toLocaleString('en-CA')} ${length === 1 ? 'character' : 'characters'}`;

/** `tab`: the report whose comment is asked for. One the student has none in shows this report's own.
    `notKnown`: what is said of a comment that may not have loaded. */
export function cardOf(
  comment: StudentComment,
  reports: readonly Report[],
  tab: string,
  notKnown: NothingToRead,
): CommentOnCard {
  const nameOf = (report: number) => reports.find(({ number }) => number === report)?.name ?? `Report ${report}`;
  const own = { id: String(THIS), name: LABELS.thisReport, tip: LABELS.thisReportTip };
  const before = comment.earlier ?? [];
  const others = before.map(({ report }) => {
    const name = nameOf(report);
    return { id: String(report), name, tip: `The comment in ${name}. Read only.` };
  });
  const earlier = before.find(({ report }) => String(report) === tab);
  const text = earlier?.text ?? comment.text ?? '';
  const isOld = !earlier && comment.mayHaveOldPronouns;
  const copies = !earlier && !isOld && text.trim() ? text : '';
  return {
    tabs: others.length ? [own, ...others] : [],
    chosen: earlier ? tab : own.id,
    earlier: earlier ? `${nameOf(earlier.report)} · read only` : '',
    approved: !earlier && comment.isApproved ? `Approved ${comment.approvedOn}`.trim() : '',
    paragraphs: paragraphsOf(text),
    copies,
    count: countOf(copies),
    mayHaveOldPronouns: isOld,
    empty: text.trim() ? null : comment.text === null ? notKnown : NO_COMMENT,
  };
}
