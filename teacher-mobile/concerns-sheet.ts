// @ts-check
/* concerns-sheet.ts: a student's open concerns, each with its one-tap follow-ups, in a sheet over their page. */
import type { ClassObservation } from '../data-api/classObservations.ts';
import { readClassObservations } from '../data-api/classObservations.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { FOLLOW_UPS } from '../features/observations/model/followUps.ts';
import { html } from '../shared/html.ts';
import { readNotes } from './observe-notes.ts';
import { wordsHtml } from './private-words.ts';

/** The last written first. */
export const openConcerns = (classId: ClassId, studentId: StudentId): readonly ClassObservation[] =>
  readClassObservations(classId)
    .filter(note => note.studentId === studentId && note.isOpenConcern)
    .sort((a, b) => b.written.localeCompare(a.written));

const DAY = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

export function concernsSheetHtml(classId: ClassId, studentId: StudentId): string {
  const { toCard } = readNotes(classId);
  const cards = openConcerns(classId, studentId).map(note => {
    const ways = FOLLOW_UPS.map(
      ({ id, name }) =>
        html`<button type="button" class="m-sp-concern-btn${id === 'resolved' ? ' is-resolved' : ''}" data-sp-action="follow-up" data-cid="${classId}" data-sid="${studentId}" data-obid="${note.id}" data-kind="${id}">${name}</button>`,
    );
    return html`<div class="m-sp-concern"><div class="m-sp-concern-top"><span class="m-sp-concern-type">Concern</span><span class="m-sp-when">${DAY.format(new Date(`${note.day}T00:00:00`))}</span><span class="m-sp-chip m-sp-chip-alert m-sp-open">Open</span></div>${wordsHtml(toCard(note), 'm-sp-concern-text')}<div class="m-sp-concern-acts">${ways}</div></div>`;
  });
  return String(html`<div class="m-sp-concerns">${cards}</div>`);
}
