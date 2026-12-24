import { trySavingAgain } from '../../../data-api/saving.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import type { NothingToRead } from '../model/empty.ts';

/** In place of a comment, or of a student. */
export const InPlace = ({ empty }: { readonly empty: NothingToRead }) => (
  <Nothing title={empty.title} hint={empty.hint} onTryAgain={empty.canTryAgain ? trySavingAgain : null} />
);
