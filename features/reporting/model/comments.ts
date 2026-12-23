// What Write Comments says of the comments saved: beside each name, in its bar and on the comment's card.
import type { Report, StudentComment } from '../../../data-api/reportComments.ts';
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
export function readyOf(comments: readonly StudentComment[]) {
  const [ready, all] = [comments.filter(({ isApproved }) => isApproved).length, comments.length];
  const isAll = all > 0 && ready === all;
  return { ready, all, isAll, words: isAll ? `All ${all} Ready` : `${ready} of ${all} Ready` };
}

/** The comment on the card. 0 is this report's own, which no report is numbered. */
const THIS = 0;

export interface Card {
  /** This report and the earlier ones with a comment. None when there is only this one. */
  readonly tabs: readonly { readonly id: string; readonly name: string; readonly tip: string }[];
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
  /** Why there is nothing to read, or null. */
  readonly without: 'none' | 'not known' | null;
}

const paragraphsOf = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map(each => each.trim())
    .filter(Boolean);

const countOf = ({ length }: string) =>
  `${length.toLocaleString('en-CA')} ${length === 1 ? 'character' : 'characters'}`;

/** `tab`: the report whose comment is asked for. One the student has none in shows this report's own. */
export function cardOf(comment: StudentComment, reports: readonly Report[], tab: string): Card {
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
    without: text.trim() ? null : comment.text === null ? 'not known' : 'none',
  };
}

/** The one above (-1) or below (1) in the list. Past the last is Print Reports; above the first there is nobody. */
export function beside<T extends { readonly id: string }>(
  students: readonly T[],
  id: string,
  by: -1 | 1,
): T | 'print' | null {
  const at = students.findIndex(student => student.id === id) + by;
  return students[at] ?? (by === 1 ? 'print' : null);
}
