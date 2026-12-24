import { expect, it } from 'vitest';
import { toMomentId } from '../../../data-api/ids.ts';
import type { TranscriptLine, Transcripts } from '../../../data-api/transcripts.ts';
import { lineAt, makingShown, transcriptShown } from '../model/transcript.ts';
import { ana, madePart, madePerson } from './made.ts';

const parts = [madePart('one', 10_000, 'Opening'), madePart('two', 10_000)];
const line = (at: number, part: number, text: string): TranscriptLine => ({
  at,
  part: parts[part]?.id ?? madePart('gone', 1).id,
  text,
});
const words = [line(12_000, 1, 'Then.'), line(0, 0, 'First.'), line(4000, 0, 'Next.'), line(5000, 9, 'Cut out.')];
const shown = (transcripts: Transcripts, picked: 'own' | null = null, at = 4500) =>
  transcriptShown(
    transcripts,
    picked,
    parts,
    [madePerson(ana)],
    [{ id: toMomentId('m'), at, rowId: null, text: 'Slow.' }],
  );

it('groups the lines by part and speaker, with each comment in the line it falls in (K10 K12a)', () => {
  const { parts: groups, starts } = shown({ students: words, own: null });
  expect(groups.map(({ name, lines }) => [name, lines.map(({ text, moments }) => [text, moments.length])])).toEqual([
    [
      'Opening · Ana Abe',
      [
        ['First.', 0],
        ['Next.', 1],
      ],
    ],
    ['Part 2 · Ana Abe', [['Then.', 0]]],
  ]);
  expect([lineAt(starts, 0), lineAt(starts, 11_999), lineAt(starts, 12_000), lineAt(starts, -1)]).toEqual([
    0, 1, 2, -1,
  ]);
});

it('shows the students’ first, says whose it is, and never calls the teacher’s the students’ (K2 K2a K3)', () => {
  const own = [line(0, 0, 'Mine.')];
  expect(shown({ students: null, own: null })).toMatchObject({
    kind: null,
    from: 'None Sent',
    make: 'Make a Transcript Here',
  });
  expect(shown({ students: words, own: null })).toMatchObject({
    kind: 'students',
    make: 'Make My Own',
    hasBoth: false,
  });
  expect(shown({ students: words, own })).toMatchObject({ kind: 'students', make: 'Make It Again', hasBoth: true });
  expect(shown({ students: words, own }, 'own')).toMatchObject({ kind: 'own', from: 'Made on Your Computer' });
});

it('says how far it has got, and First Time only while something is coming (K6)', () => {
  expect(makingShown({ stage: 'ready', loaded: 38e6, total: 77e6 }, parts)).toMatchObject({
    ready: '38 of 77 MB · First Time on This Computer',
    percent: 49,
  });
  expect(makingShown({ stage: 'ready', loaded: 0, total: 0 }, parts).ready).toBe('');
  expect(makingShown({ stage: 'part', number: 2, of: 2 }, parts)).toEqual({
    ready: '',
    writing: 'Writing Out Part 2',
    step: 'Part 2 of 2',
    percent: 50,
  });
});
