// What is in a hand-in: its pages, its writing, and the document it was handed in as.
import type { KeptWorkFile, WorkLink } from '../data-api/workFiles.ts';
import { KeptFile } from '../shared/kept-file.ts';
import type { Handin } from './sentWork.ts';

/** A document kept as it is, by the end of its type. */
const ENDS: Readonly<Record<string, keyof typeof KeptFile.KINDS>> = {
  'vnd.apple.pages': 'pages',
  msword: 'doc',
  'presentationml.presentation': 'pptx',
  'ms-powerpoint': 'ppt',
  'spreadsheetml.sheet': 'xlsx',
  'ms-excel': 'xls',
  'vnd.apple.keynote': 'key',
  'vnd.apple.numbers': 'numbers',
};
export const kindOf = (type: string): keyof typeof KeptFile.KINDS | null =>
  Object.entries(ENDS).find(([ends]) => type.endsWith(ends))?.[1] ?? null;

type Sent = Pick<Handin, 'id' | 'files' | 'writing' | 'link'>;

export const pagesIn = ({ files }: Pick<Sent, 'files'>): Handin['files'] => files.filter(({ kind }) => kind === 'page');
export const originalIn = ({ files }: Pick<Sent, 'files'>) => files.find(({ kind }) => kind === 'original') ?? null;

/** The document it was handed in as, and the app that reads it. Null for a Word file, which is read as writing. */
export function originalOf(sent: Pick<Sent, 'files'>): (typeof KeptFile.KINDS)[keyof typeof KeptFile.KINDS] | null {
  const kind = kindOf(originalIn(sent)?.type ?? '');
  return kind && KeptFile.KINDS[kind];
}

/** With writing beside it, a document is only what that was made from. Pages are never made from one of these: they are the
    teacher's, added to it. */
export const keptIn = (parts: readonly Sent[]): readonly KeptWorkFile[] =>
  parts.flatMap(one => {
    const original = one.writing ? null : originalOf(one);
    return original ? [{ id: one.id, ...original }] : [];
  });

/** A link sent in place of a recording is the recording's (recordings.ts). */
export const linksIn = (_parts: readonly Sent[]): readonly WorkLink[] => [];

/** "Writing", "Pages File", "2 photos". Empty for none of these. */
export function wordsOf(parts: readonly Sent[]): readonly string[] {
  const photos = parts.reduce((sum, one) => sum + pagesIn(one).length, 0);
  return [
    ...(parts.some(({ writing }) => writing) ? ['Writing'] : []),
    ...keptIn(parts).map(({ what }) => what),
    ...(photos ? [`${photos} ${photos === 1 ? 'photo' : 'photos'}`] : []),
  ];
}
