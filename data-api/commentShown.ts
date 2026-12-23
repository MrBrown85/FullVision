// A saved comment's words as today's page shows them (teacher/report-questionnaire.ts, _shownText). It changes some
// before the teacher sees them, so the words as they are saved could send home a date that has passed.
import { readToday } from './classObservations.ts';
import { readTerms } from './classes.ts';
import type { ClassId } from './ids.ts';
import { parseLocalDate } from './layer.ts';

/** Comments were saved as HTML once. A new line for each block, no tags. */
export function plainText(saved: string): string {
  if (!/<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i.test(saved)) return saved;
  return saved
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** What a Deadline sentence said before a date was picked, in comments saved before Nov 2. */
const UNPICKED = '[date]';

/** The first and last days a deadline can be: the class's terms, else September to June. */
function schoolYear(classId: ClassId, today: string): { readonly first: string; readonly last: string } {
  const terms = readTerms(classId);
  const first = terms.flatMap(({ starts }) => starts || []).sort()[0];
  const last = terms
    .flatMap(({ ends }) => ends || [])
    .sort()
    .at(-1);
  if (first && last) return { first, last };
  const fall = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) >= 8 ? 0 : 1);
  return { first: `${fall}-09-01`, last: `${fall + 1}-06-30` };
}

/** "December 10", '' when it is no day. */
function dayNamed(deadline: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? parseLocalDate(deadline) : new Date(Number.NaN);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

/** The text's sentences, each with the space after it. */
function sentencesOf(text: string): string[] {
  const ends = [...text.matchAll(/[.!?…]+["”]?(\s+|$)/g)].map(end => end.index + end[0].length);
  return [0, ...ends].map((from, i) => text.slice(from, ends[i]));
}

/** An unapproved comment's IE deadline: a sentence that still waits for a date says the one picked. With none picked,
    or one that has passed or is after the school year, that sentence is left out, and so is one that names the date. */
export function withDeadline(classId: ClassId, text: string, deadline: string): string {
  const today = readToday(classId);
  const { first, last } = schoolYear(classId, today);
  const named = dayNamed(deadline);
  const stands = named !== '' && deadline >= today && deadline >= first && deadline <= last;
  if (stands) return text.split(UNPICKED).join(named);
  // "December 1" is not in "December 18".
  const old = named && new RegExp(`${named}(?!\\d)`);
  const isKept = (sentence: string) =>
    !sentence.includes(UNPICKED) && !(old && old.test(sentence) && /\bIE\b/.test(sentence));
  if (isKept(text)) return text;
  const kept = sentencesOf(text).filter(isKept).join('');
  return /\s$/.test(text) ? kept : kept.trimEnd();
}

const THEY = ['they', 'them', 'their', 'themselves'];
const SETS = [['he', 'him', 'his', 'himself'], ['she', 'her', 'hers', 'herself'], THEY];

/** Whether an unapproved comment may have been written with other pronouns than the student has now. Today's page
    writes the bank's sentences again with the new ones when it opens such a comment, and saves it. Which sentences are
    the bank's takes the bank to tell, so this can say yes to a comment that today's page would leave as it is.
    `written`: the pronouns kept with the comment. */
export function mayHaveOldPronouns(text: string, pronouns: string, written: readonly string[]): boolean {
  const own = pronouns.toLowerCase().match(/[a-z]{2,}/g) ?? [];
  // None on file, or words that are no set of pronouns ("not set"), read as they.
  const now = pronouns.includes('/') ? [...own, ...(SETS.find(set => set[0] === own[0]) ?? [])] : THEY;
  const holds = (sentence: string, words: readonly string[]) =>
    new RegExp(`(^|[^a-z])(${words.join('|')})($|[^a-z])`, 'i').test(sentence);
  return [...SETS, written].some(set => {
    const others = set.filter(word => /^[a-z]+$/i.test(word) && !now.includes(word.toLowerCase()));
    // "They" is a word for assignments and classmates too: not counted beside the student's own.
    const isTheirs = (sentence: string) => holds(sentence, others) && !(set === THEY && holds(sentence, now));
    return others.length > 0 && sentencesOf(text).some(isTheirs);
  });
}
