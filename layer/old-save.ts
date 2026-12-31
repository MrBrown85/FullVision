// A save the app before Dec 29 2026 left waiting, as Sign Out counts it (before.ts, app/before.ts).
export interface OldSave {
  readonly id: string;
  readonly owner?: string | null;
  readonly endpoint?: string;
  readonly payload?: unknown;
}

/** Whether losing it loses a teacher something. One only says which class was looked at. Another asks where to put photos,
    which are counted themselves. */
export const isWork = ({ endpoint }: OldSave): boolean =>
  endpoint !== 'note_course_opened' && endpoint !== 'start_work_upload';
