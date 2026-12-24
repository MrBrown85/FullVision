// What an approved comment that no longer matches says of why: "“Lab 3” was marked after Dec 9, so one sentence no longer
// matches the gradebook."
import { engine } from '../../../data-api/commentEngine.ts';
import type { Change, Checked } from './checks.ts';

const CLASS_LINES: Readonly<Record<string, string>> = {
  closing: 'the closing sentence',
  support: 'the support line',
  late_work: 'the late-work line',
};

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);
const noLonger = (count: number): string =>
  count === 1 ? 'one sentence no longer matches' : `${engine().numberWords(count)} sentences no longer match`;

function marksNote({ pieces, hasMoved }: Checked, count: number, day: string): string {
  // The marks are as they were at approval: the sentence was already out of date.
  if (!hasMoved) return `${capital(noLonger(count))} the gradebook.`;
  const [first, second] = pieces.map(title => engine().CommentRealiser.quoteTitle(title) || `“${title}”`);
  const marked =
    pieces.length > 2
      ? `${capital(engine().numberWords(pieces.length))} assignments were marked`
      : first && second
        ? `${first} and ${second} were marked`
        : first
          ? `${first} was marked`
          : 'Grades changed';
  return `${marked} after ${day}, so ${noLonger(count)} the gradebook.`;
}

/** `day`: when it was approved, "Dec 9". */
export function changeNote(checked: Checked, day: string): string {
  const { changes } = checked;
  const countOf = (kind: Change['kind']) => changes.filter(each => each.kind === kind).length;
  const [marks, lines, pronouns, names] = [countOf('marks'), countOf('class'), countOf('pronouns'), countOf('name')];
  const which = changes.flatMap(({ kind, line }) =>
    kind === 'class' ? (CLASS_LINES[line] ?? 'a class sentence') : [],
  );
  const who = pronouns && names ? 'The name and pronouns' : pronouns ? 'The pronouns' : 'The name';
  return [
    marks && marksNote(checked, marks, day),
    lines && `${capital(engine().listOfWords(which))} changed after ${day}, so ${noLonger(lines)} your class settings.`,
    (pronouns || names) && `${who} changed after ${day}, so ${noLonger(pronouns + names)} ${pronouns ? 'them' : 'it'}.`,
    'Approved text is never changed for you.',
  ]
    .filter(Boolean)
    .join(' ');
}
