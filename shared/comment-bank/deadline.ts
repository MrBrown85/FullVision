/* The date an Insufficient Evidence comment gives a student. */
import { commentSource } from '../comment-source.ts';
import { parseLocalDate } from '../names-and-dates.ts';

/* The deadline as the comment says it ("December 18"), or '' until the
   teacher picks one: no Deadline sentence is drafted until then (Colin,
   Nov 2: "Withhold the deadline until a date is picked"). */
export function deadlineText(iso: string | null | undefined) {
  const d = String(iso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const date = parseLocalDate(d);
  return isNaN(date as unknown as number) ? '' : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/* The school year a deadline is picked in: the class's first reporting
   term's start to its last term's end; with no terms, September 1 to June
   30 of the school year today falls in. { start, end } as YYYY-MM-DD. */
function schoolYear(cid: string, today: string) {
  const terms = commentSource().terms(cid);
  const starts = terms
    .map(function (t: { starts_on?: string }) {
      return t.starts_on;
    })
    .filter(Boolean)
    .sort();
  const ends = terms
    .map(function (t: { ends_on?: string }) {
      return t.ends_on;
    })
    .filter(Boolean)
    .sort();
  if (starts.length && ends.length) return { start: starts[0], end: ends[ends.length - 1] };
  const y = Number(String(today).slice(0, 4));
  const fall = Number(String(today).slice(5, 7)) >= 8;
  return { start: (fall ? y : y - 1) + '-09-01', end: (fall ? y + 1 : y) + '-06-30' };
}

function _todayFor(cid: string) {
  return commentSource().today(cid);
}

/* The days a deadline can fall on: from today (or the year's start) to
   the end of the school year. { min, max } as YYYY-MM-DD. */
export function deadlineRange(cid: string, today: string) {
  today = today || _todayFor(cid);
  const yr = schoolYear(cid, today);
  return { min: today > yr.start! ? today : yr.start, max: yr.end };
}

/* Whether a saved deadline can stand: a real date from today to the last
   school day. One that has passed, or falls after the school year, is
   treated as not picked: no Deadline sentence; Approve and Next goes to the deadline. */
export function deadlineOk(cid: string, iso: string | null | undefined, today?: string) {
  const d = String(iso || '').slice(0, 10);
  if (!deadlineText(d)) return false;
  const r = deadlineRange(cid, today!);
  return d >= r.min! && d <= r.max!;
}

/* The deadline the comment says, '' until a date is picked that can
   stand (deadlineOk, through the facts). */
export function _deadlineOf(f: CbFacts) {
  const g = (f && f.grade) || {};
  return g.ieDeadlineOk === false ? '' : deadlineText(g.ieDeadline);
}

/* The placeholder a Deadline sentence said before a date was picked,
   in comments saved before Nov 2. */
export const DATE_PLACEHOLDER = '[date]';

/* Whether a sentence holds the date as a whole: "December 1" is not in
   "December 18". */
function _holdsDate(text: string, date: string) {
  if (!date) return false;
  let at = String(text || '').indexOf(date);
  while (at >= 0) {
    if (!/[0-9]/.test(text.charAt(at + date.length))) return true;
    at = text.indexOf(date, at + 1);
  }
  return false;
}

/* A comment with the old [date] placeholder dealt with: each sentence
   that holds it is taken out while no deadline is picked (`iso` empty),
   else the placeholder says the date. Everything else stays as written.
   A comment without the placeholder comes back unchanged. With `ok`
   false the saved date cannot stand (deadlineOk): it counts as not
   picked, and the Deadline sentence that says it (the date and "IE") is
   taken out too until a new date is picked. */
export function withDeadline(text: string | null | undefined, iso: string, ok?: boolean) {
  const t = String(text == null ? '' : text);
  const stale = ok === false ? deadlineText(iso) : '';
  const staleIn = function (piece: string) {
    return !!stale && _holdsDate(piece, stale) && /\bIE\b/.test(piece);
  };
  if (t.indexOf(DATE_PLACEHOLDER) < 0 && !staleIn(t)) return t;
  const date = ok === false ? '' : deadlineText(iso);
  if (date) return t.split(DATE_PLACEHOLDER).join(date);
  // The comment's sentences with the space after each, ended by . ! ? or
  // … (and a closing quote) where the next sentence starts.
  const re = /[.!?…]+["”]?(\s+|$)/g;
  let out = '';
  let from = 0;
  let m;
  const keep = function (piece: string) {
    if (piece.indexOf(DATE_PLACEHOLDER) < 0 && !staleIn(piece)) out += piece;
  };
  while ((m = re.exec(t))) {
    if (!m[0]) {
      re.lastIndex++;
      continue;
    }
    keep(t.slice(from, m.index + m[0].length));
    from = m.index + m[0].length;
  }
  if (from < t.length) keep(t.slice(from));
  // The sentence taken out was the last: no space left trailing.
  return /\s$/.test(t) ? out : out.replace(/\s+$/, '');
}
