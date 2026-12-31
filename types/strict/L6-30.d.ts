// Shapes shared by the files of strict batch L6-30 (data-config-settings.js, data-markup.js, data-quiz-tries.js, cm-grading.js). Types only.

import type { Json } from '../database.js';

/** One mark on a page of work. Everything beyond `type` and a note's `text` is kept as sent. */
export interface Mark {
  type: string;
  text?: string;
}
