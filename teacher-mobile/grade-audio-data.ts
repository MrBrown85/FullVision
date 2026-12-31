// @ts-check
/* grade-audio-data.ts — a student's recording on the phone's grading card, as the door has it, and the comments at its
   moments, read and saved. grade-audio.ts draws them. */
import { type StudentId, toMomentId, toRowId } from '../data-api/ids.ts';
import type { Cell } from '../data-api/marks.ts';
import { readMoments, readRecording, type Recording as Sent, saveMoments } from '../data-api/recordings.ts';
import { readSound } from '../data-api/recordingSound.ts';
import type { GaRec } from './grade-audio-model.ts';

/** The recording to grade: sent, with at least one part. */
export function recordingOn({ classId, studentId, assessmentId }: Cell): Sent | null {
  const rec = readRecording(classId, studentId, assessmentId);
  return rec && rec.parts.length ? rec : null;
}

/** The link sent, with a recording or on its own. */
export const linkOn = ({ classId, studentId, assessmentId }: Cell) =>
  readRecording(classId, studentId, assessmentId)?.link ?? null;

/** Its parts with the stretches of each that play, as the player has them, and who is in it. */
export function partsOf(cell: Cell, { parts, people }: Sent): GaRec {
  const played: RecPart[] = JSON.parse(readSound(cell, false)).segments.map((each: { part: RecPart }) => each.part);
  return {
    parts: parts.flatMap(({ id }) => played.find(part => part.id === id) || []),
    members: people.map(({ id, name, initials }) => ({ id: id, name: name, initials: initials })),
  };
}

/** Its comments, as they are now. `owner`: whose hand-in it is. */
export const commentsOf = ({ classId, assessmentId }: Cell, owner: StudentId): RecComment[] =>
  readMoments(classId, owner, assessmentId).map(({ id, at, rowId, text }) => ({
    id: id,
    at: at,
    crit: rowId,
    text: text,
  }));

/** Saves them all. One that doesn't reach the server is held and sent again; a failure shows only on the sync dot. */
export const keepComments = (cell: Cell, owner: StudentId, comments: readonly RecComment[]) =>
  saveMoments(
    cell,
    owner,
    comments.map(({ id, at, crit, text }) => ({
      id: toMomentId(id),
      at: at,
      rowId: crit ? toRowId(crit) : null,
      text: text,
    })),
  );
