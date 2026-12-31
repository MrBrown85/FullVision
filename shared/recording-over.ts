/* recording-over.ts: a sent recording's length against the piece's Maximum Length, where the teacher sees it: "6:40 (1:40 over)".
   A recording never stops at the limit on the student's page (Colin, Dec 2: "Yes, warn only"; s/rec-limit.ts), so the
   teacher
   is told how far past it one ran. Plain words, never a warning colour, and nothing else changes. */
import { RecordingModel } from './recording-model.ts';

/** `max`: in milliseconds, or null for no limit. */
export function lengthOver(ms: number, max: number | null): string {
  const long = RecordingModel.fmt(ms);
  // Whole seconds, as the time reads: 5:00 against 5 min is not over.
  const over = max ? Math.floor(ms / 1000) * 1000 - max : 0;
  return over > 0 ? `${long} (${RecordingModel.fmt(over)} over)` : long;
}
