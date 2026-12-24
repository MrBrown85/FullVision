import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { LABELS } from '../model/labels.ts';
import { count } from '../model/panel.ts';
import css from './UseElsewhere.module.css';

export interface OtherClass {
  readonly id: ClassId;
  readonly name: string;
  /** It has its own words for this part, which these would replace. */
  readonly isOwn: boolean;
}

/** Use This Wording in My Other Classes. `classes` is null while they load. */
export function UseElsewhere(props: {
  readonly part: string;
  readonly classes: readonly OtherClass[] | null;
  readonly onUse: (ids: readonly ClassId[]) => void;
  readonly onClose: () => void;
}) {
  const { classes, onUse, onClose } = props;
  const [ticked, setTicked] = useState<readonly ClassId[]>([]);
  return (
    <Box title={LABELS.useElsewhere} onClose={onClose}>
      <p className={css['about']}>{props.part}, as it is in this class now.</p>
      <div className={css['classes']}>
        {classes?.map(({ id, name, isOwn }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={ticked.includes(id)}
              onChange={event =>
                setTicked(event.currentTarget.checked ? [...ticked, id] : ticked.filter(each => each !== id))
              }
            />
            <span>
              {name}
              {isOwn && <small>Has its own wording. This replaces it.</small>}
            </span>
          </label>
        ))}
      </div>
      <Foot>
        <button type="button" className={css['cancel']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button type="button" className={css['use']} disabled={!ticked.length} onClick={() => onUse(ticked)}>
          Use in {count(ticked.length, 'Class', 'Classes')}
        </button>
      </Foot>
    </Box>
  );
}
