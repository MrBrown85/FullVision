import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import css from './HeadingTip.module.css';

/** What a heading stands for. */
export interface About {
  /** '' for a title, or a criterion, whose name is not a code. */
  readonly code: string;
  readonly words: string;
  readonly folder: string;
  readonly iCan: readonly string[];
}

const GAP = 6;
const place: Place = (heading, tip) => centredAt(heading.bottom + GAP, heading, tip);

/** A competency in full under its code, or a long title under itself, kept inside the window. */
export function HeadingTip(props: { readonly on: HTMLElement; readonly about: About; readonly onGone: () => void }) {
  const { on, about } = props;
  return (
    <HoverCard look="tip" on={() => on} place={place} onGone={props.onGone}>
      {about.code && <strong>{about.code} </strong>}
      {about.words}
      {about.folder && <div className={css['folder']}>{about.folder}</div>}
      {about.iCan.length > 0 && (
        <ul className={css['iCan']}>
          {about.iCan.map(statement => (
            <li key={statement}>{statement}</li>
          ))}
        </ul>
      )}
    </HoverCard>
  );
}
