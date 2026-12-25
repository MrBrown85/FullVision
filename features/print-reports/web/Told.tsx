import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Undo } from './useUndo.ts';

/** What was just changed, with its Undo. A box draws it inside itself: nothing outside an open box can be pressed. */
export const Told = ({ page, told }: { readonly page: Undo; readonly told: NonNullable<Undo['told']> }) => (
  <UndoMessage key={told.key} words={told.words} onUndo={told.undo} onGone={page.forget} />
);
