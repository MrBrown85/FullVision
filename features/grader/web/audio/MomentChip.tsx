import type { RowId } from '../../../../data-api/ids.ts';
import { clock } from '../../../../data-api/recordings.ts';
import { timeFor } from '../../model/moments.ts';
import { AudioIcon } from './AudioIcon.tsx';
import css from './MomentChip.module.css';
import type { Session } from './session.ts';
import { useSessionNow } from './useListening.ts';

/** On a criterion: the moment of the recording its level was picked at, or of its first comment. A press plays from it. */
export function MomentChip({ session, rowId }: { readonly session: Session | null; readonly rowId: RowId }) {
  const at = useSessionNow(session, now => timeFor(now.moments, rowId), null);
  if (at === null || !session?.card) return null;
  const time = clock(at);
  return (
    <button
      type="button"
      className={css['chip']}
      aria-label={`Play the recording at ${time}`}
      onClick={() => session.go(at, true)}
    >
      <AudioIcon name="play" size={10} />
      {time}
    </button>
  );
}
