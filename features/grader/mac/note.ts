// The sentence the Note for the Report makes, for the Mac (web/ReportNote.tsx).
import type { Cell } from '../../../data-api/marks.ts';
import type { NoteRead } from '../../../data-api/reportNoteRead.ts';
import { readNoteRead } from '../../../data-api/reportNoteRead.ts';

export const noteReadOf = (cell: Cell, note: string): NoteRead | null => readNoteRead(cell, note);
