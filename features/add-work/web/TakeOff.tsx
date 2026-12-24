import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import css from './File.module.css';

/** × on a file. */
export const TakeOff = ({ name, onPress }: { readonly name: string; readonly onPress: () => void }) => (
  <button
    type="button"
    className={css['off']}
    aria-label={`${LABELS.takeOff}: ${name}`}
    title={LABELS.takeOff}
    // Never the second click of two: the next file may be under it by then.
    onClick={event => event.detail < 2 && onPress()}
  >
    <Icon name="close" />
  </button>
);
