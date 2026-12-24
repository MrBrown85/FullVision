// Recent Assessments, where a class with no Inbox has one.
import { hasSendWork, readDueWork, readRecentWork } from '../../../data-api/recentWork.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { recentRows } from './rowFit.ts';

export interface RecentRow {
  readonly id: AssessmentId;
  readonly title: string;
  /** "18 of 26 assessed", or "Due Fri, Dec 4". */
  readonly words: string;
}

export interface RecentTile {
  readonly rows: readonly RecentRow[];
  readonly comingUp: readonly RecentRow[];
  /** Send Work is off, and the tile says what it would do. */
  readonly offersSendWork: boolean;
}

const MOST = 12;
const MOST_DUE = 3;

const words = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/** "Fri, Dec 4" */
export const dueDay = (day: string): string => words.format(new Date(`${day}T12:00`));

/** As many as fit in a tile this tall. */
export function readRecentTile(classId: ClassId, height: number): RecentTile {
  const offersSendWork = !hasSendWork(classId);
  const due = offersSendWork ? readDueWork(classId).slice(0, MOST_DUE) : [];
  return {
    rows: readRecentWork(classId, String(MOST))
      .slice(0, recentRows(height, due.length, offersSendWork))
      .map(({ id, title, assessed, students }) => ({ id, title, words: `${assessed} of ${students} assessed` })),
    comingUp: due.map(each => ({ id: each.id, title: each.title, words: `Due ${dueDay(each.due)}` })),
    offersSendWork,
  };
}
