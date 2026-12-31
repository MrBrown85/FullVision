// The recording a student is graded on, as it is kept: their own, or the group's, which is under whoever sent it. Its parts
// are the hand-in's own files; with a link sent in place of one, there are none.
import { fieldsOf } from '../data-api/check.ts';
import type { Cell } from '../data-api/marks.ts';
import type { RawPart } from '../data-api/soundParts.ts';
import { rawPart } from '../data-api/soundParts.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { Handin, WorkCell } from './sentWork.ts';
import { againOf, sentOf } from './sentWork.ts';

/** A group's recording before a link one of them sent. */
export function recordingIn(cell: WorkCell, isFirst = false): Handin | null {
  const all = sentOf(cell, isFirst);
  return all.find(({ recording }) => recording) ?? all.find(({ link }) => link) ?? null;
}

const soundsIn = ({ files }: Handin): Handin['files'] => files.filter(({ kind }) => kind === 'audio');

/** A part goes by one id in each sending it is in. */
export const partsIn = (sent: Handin): readonly RawPart[] =>
  soundsIn(sent).map(({ audio, type }) => rawPart({ ...audio, id: fieldsOf(audio)['part'], mime: type }));

/** A part's own file. Rejects when it can't be had. */
export async function soundFile(classId: ClassId, sent: Handin, partId: string): Promise<Blob> {
  const file = soundsIn(sent).find(({ audio }) => fieldsOf(audio)['part'] === partId);
  if (!file) throw new Error('not_found');
  return layer().files.open(classId, file, 'whole');
}

export interface Raw {
  /** Whose hand-in it is. */
  readonly owner: StudentId;
  readonly parts: readonly RawPart[];
  readonly sent: Handin;
}

/** `isFirst`: the first try's, while a second is in. */
export function rawRecording(cell: Cell, isFirst = false): Raw | null {
  const sent = recordingIn(cell, isFirst);
  return sent?.student ? { owner: sent.student, parts: partsIn(sent), sent } : null;
}

/** The first sending of it, once it is in again. Null when it came once. */
export function firstSent(
  { classId, assessmentId }: Cell,
  { owner, sent }: Pick<Raw, 'owner' | 'sent'>,
): Handin | null {
  const again = againOf({ classId, assessmentId, studentId: owner });
  return again?.second?.id === sent.id ? again.first : null;
}

/** The parts sent the first time. Null when it came once, or came again as it was. */
export function rawFirst(cell: Cell, raw: Raw): readonly RawPart[] | null {
  const first = firstSent(cell, raw);
  const parts = first ? partsIn(first) : [];
  return parts.length && raw.parts.some(({ id }) => !parts.some(part => part.id === id)) ? parts : null;
}
