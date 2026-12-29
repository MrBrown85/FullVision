// @ts-check
/* markup-state.ts — the phone's Mark Up screen as it stands: one copy, read and written by the files that open and save it
   (markup.ts), draw it (markup-view.ts), change its marks (markup-marks.ts) and follow the fingers (markup-fingers.ts).
   And whose page it is. A mark here has the shape the screens' one drawer takes (shared/markup-draw.ts): x and y are
   fractions of the page from its top left, and a line's points are [x, y] pairs. */
import type { PageId } from '../data-api/ids.ts';
import { type PageMark, stored } from '../data-api/markShapes.ts';
import { firstNameOf, studentAt } from './grade-shared.ts';
import { workAt } from './grade-work-in.ts';

/** `s`: the open screen; null while it is closed. `seq` goes up whenever the page shown changes or the screen closes. */
export const MarkUp = { s: null as MkState | null, seq: 0 };

export const MAX_MARKS = 500;
export const MAX_NOTE = 500;

type Work = Pick<MkState, 'cid' | 'aid' | 'sid'>;

/** The pages the card shows: the group's on a One per Group piece, else the student's own. */
export const pagesOf = ({ cid, sid, aid }: Work): readonly { id: PageId; shape: number | null }[] =>
  workAt(cid, sid, aid)?.sent?.pages ?? [];
export const pageShown = () => (MarkUp.s ? pagesOf(MarkUp.s)[MarkUp.s.page] || null : null);

export const nameOf = ({ cid, sid }: Work) => studentAt(cid, sid)?.name ?? '';
export const firstOf = ({ cid, sid }: Work) => firstNameOf(studentAt(cid, sid));

/** A page's marks as this screen draws and changes them. */
export const drawn = (marks: readonly PageMark[]): MkMark[] => marks.map(stored);

/** The notes, in the order they were made: their numbers on the page. */
export const notesOf = (s: MkState) => s.marks.filter(m => m.type === 'note');
