import type { ObservationId } from '../../../data-api/ids.ts';
import type { CommentNoteFilter } from '../model/panels.ts';

/** What to open over the boxes: every skill, or the observations, of one type or at one of them. */
export type PanelAsk =
  | { readonly kind: 'skills' }
  | { readonly kind: 'notes'; readonly filter: CommentNoteFilter; readonly at: ObservationId | null };
