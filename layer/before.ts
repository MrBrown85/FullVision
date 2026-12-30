// What the app before FullVision moved had yet to send. A browser keeps it nowhere but in today's own outbox. The iPhone app
// keeps a copy (app/before.ts).
import type { TeacherId } from './ids.ts';

/** Its saves, by their ids there. */
export interface Before {
  /** Those today's tables have not taken. */
  left(): readonly string[];
  /** They have this one now. */
  taken(id: string): void;
}

export function openBefore(_teacher: TeacherId): Before | null {
  return null;
}
