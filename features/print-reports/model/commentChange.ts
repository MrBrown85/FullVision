// A Teacher Comment changed on the page and not saved yet: which words came and went, and what is said of it.

export interface Span {
  readonly kind: 'same' | 'added' | 'removed';
  readonly text: string;
}

/** Past this many words by words it is said to be all new: finding the changes would hold up the page. */
const MOST = 4_000_000;

const wordsIn = (text: string): readonly string[] => text.split(/(\s+)/).filter(Boolean);

/** The words of both, in order, by the longest run they share. */
export function changesIn(before: string, after: string): readonly Span[] {
  const [a, b] = [wordsIn(before), wordsIn(after)];
  const spans: { kind: Span['kind']; text: string }[] = [];
  const add = (kind: Span['kind'], text: string) => {
    const last = spans.at(-1);
    if (last?.kind === kind) last.text += text;
    else if (text) spans.push({ kind, text });
  };
  if (a.length * b.length > MOST) {
    add('removed', before);
    add('added', after);
    return spans;
  }
  const wide = b.length + 1;
  const shared = new Uint32Array((a.length + 1) * wide);
  const at = (i: number, j: number) => shared[i * wide + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      shared[i * wide + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && a[i] === b[j]) {
      add('same', a[i] ?? '');
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && at(i + 1, j) >= at(i, j + 1))) add('removed', a[i++] ?? '');
    else add('added', b[j++] ?? '');
  }
  return spans;
}

const count = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const words = (n: number): string => `${n} ${n === 1 ? 'word' : 'words'}`;

/** "6 words added, 1 word removed", "Spacing changed", "No changes", or for a first comment "42 words". */
export function changeWords(before: string, after: string): string {
  if (before.trimEnd() === after.trimEnd()) return 'No changes';
  if (!before.trim()) return words(count(after));
  const spans = changesIn(before.trimEnd(), after.trimEnd());
  const total = (kind: Span['kind']) =>
    spans.filter(span => span.kind === kind).reduce((sum, { text }) => sum + count(text), 0);
  const [added, removed] = [total('added'), total('removed')];
  const said = [added && `${words(added)} added`, removed && `${words(removed)} removed`].filter(Boolean);
  return said.join(', ') || 'Spacing changed';
}

/** The sentences that are the teacher's own once these words are saved: theirs from before that are still there, and any
 * that are new. One deleted here is no longer kept. */
export const ownSentences = (own: readonly string[], before: readonly string[], now: readonly string[]) => [
  ...new Set(now.filter(sentence => own.includes(sentence) || !before.includes(sentence))),
];
