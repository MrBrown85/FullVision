// What Unsubmit asks, for the Mac (web/useUnsubmit.ts).
import type { UnsubmitAsk } from '../../../data-api/handIn.ts';
import { askUnsubmit } from '../../../data-api/handIn.ts';
import type { Cell } from '../../../data-api/marks.ts';

export const unsubmitAsked = (cell: Cell): Promise<UnsubmitAsk | null> => askUnsubmit(cell);
