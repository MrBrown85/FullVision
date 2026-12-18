// @ts-check
/* data-quiz-written.js — what Quiz Confirm wrote, cell by cell, on the device and on the server
   (migrations/2026121603_quiz_written_mark.sql), so a later Confirm on any device can tell its own score (which it
   may replace) from one the teacher set or changed by hand (which it never does).

   The device's copy is gb-quiz-written-<class>: { quiz: { "student|competency id" or "student|points":
   { score, mod, … } } }. A record that is behind can only keep a mark: a cell that no longer equals its record is
   treated as the teacher's. Demo Mode keeps the same copy and sends nothing. */
import { ClassCopies } from './class-copies.ts';
import { OLDEST, firstSend, readPart, sendChange, writeWaits } from './server-copy.ts';

const PART = 'quiz-written';
// one quiz's record
export type Cells = Record<string, QuizWant>;

function _all(cid: string): Record<string, Cells> {
  const all = ClassCopies.parsed(PART, cid, null);
  return _plainObject(all) ? all : {};
}
/** @param key "student|target" */
const _student = (key: string) => key.slice(0, key.indexOf('|'));

/** Sends the cells that differ between two records of a quiz; a cell now absent goes as null. A quiz or a student
 * with no server id is skipped: a quiz with tries to confirm is on the server, and so are its students.
 * */
function _send(aid: string, before: Cells, after: Cells, madeAt?: string) {
  if (!_isUuid(aid)) return;
  const cells = Object.keys(Object.assign({}, before, after))
    .filter(k => _isUuid(_student(k)) && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map(k => ({ enrollment_id: _student(k), target: k.slice(k.indexOf('|') + 1), mark: after[k] || null }));
  if (cells.length) sendChange('note_quiz_written', { p_assessment_id: aid, p_cells: cells }, 'id:' + aid, madeAt!);
}

export const QuizWritten = {
  record(cid: string, aid: string): Cells {
    const one = _all(cid)[aid];
    return _plainObject(one) ? JSON.parse(JSON.stringify(one)) : {};
  },

  /** The one writer. `here`: this device's copy only (the quiz was deleted, or the server's record was read).
   * */
  setRecord(cid: string, aid: string, cells: Cells, here?: boolean) {
    const next = _all(cid);
    const before = _plainObject(next[aid]) ? next[aid] : {};
    const some = !!cells && Object.keys(cells).length > 0;
    // Nothing kept and nothing to keep: nothing is written (a class with no quiz gets no key).
    if (!some && !(aid in next)) return;
    if (some) next[aid] = cells;
    else delete next[aid];
    ClassCopies.trySet(PART, cid, JSON.stringify(next));
    if (!here) _send(aid, before, cells || {});
  },

  /** Brings the server's record of a quiz to this device, with its tries (loadQuizTries), unless a note for it is
   * still waiting. The first read of a quiz on this device first sends each cell the answer lacks.
   *@param aid the quiz as this device names it @param id its server id */
  async readRecord(cid: string, aid: string, id: string) {
    const server = await readPart<Cells>('list_quiz_written', { p_assessment_id: id });
    if (!server) return;
    const mine = QuizWritten.record(cid, aid);
    if (firstSend(cid + ':quiz-written:' + id)) {
      const lacks: Cells = {};
      Object.keys(mine).forEach(k => k in server || (lacks[k] = mine[k]));
      _send(id, {}, lacks, OLDEST);
    }
    if (writeWaits(['note_quiz_written'], p => p.p_assessment_id === id)) return;
    // A cell of a student with no server id is this device's alone, and stays.
    Object.keys(mine).forEach(k => _isUuid(_student(k)) || (server[k] = mine[k]));
    QuizWritten.setRecord(cid, aid, server, true);
  },
};
