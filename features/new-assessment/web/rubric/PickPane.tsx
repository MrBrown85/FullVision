import type { KeyboardEvent, ReactNode } from 'react';
import { useId } from 'react';
import type { ClassId, RubricId } from '../../../../data-api/ids.ts';
import type { WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { optionId, Options } from '../../../../ui/Options.tsx';
import { LABELS } from '../../model/labels.ts';
import type { PickGroup } from '../../model/rubricPick.ts';
import css from './PickPane.module.css';
import { RubricGrid } from './RubricGrid.tsx';

/** What the box that keeps the keyboard is told of the list. */
interface ListSaid {
  readonly 'aria-controls': string;
  readonly 'aria-activedescendant': string | undefined;
}

interface Props {
  /** Whose rubrics they are, for their words. */
  readonly classId: ClassId;
  readonly groups: readonly PickGroup[];
  readonly chosen: RubricId | null;
  readonly shown: WholeRubric | null;
  /** In place of the list when there is nothing in it. */
  readonly none: string;
  /** Over the list: a search, or a class to pick. */
  readonly children: (said: ListSaid) => ReactNode;
  readonly onChoose: (id: RubricId) => void;
  readonly onUse: () => void;
  readonly onClose: () => void;
}

/** The arrows move, Enter uses it and Escape closes. */
function usePickKeys({ groups, chosen, onChoose, onUse, onClose }: Props) {
  const rows = groups.flatMap(group => group.rows);
  const at = rows.findIndex(({ id }) => id === chosen);
  const press = (event: KeyboardEvent<HTMLElement>) => {
    if (event.nativeEvent.isComposing) return;
    const by = event.target instanceof HTMLSelectElement ? undefined : { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') onClose();
    else if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) onUse();
    else if (by) {
      const next = rows[Math.max(0, Math.min(rows.length - 1, at + by))];
      if (next) onChoose(next.id);
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { lit: at < 0 ? null : at, press };
}

const linesOf = (groups: readonly PickGroup[], chosen: RubricId | null) =>
  groups.map(group => ({
    name: group.name || null,
    lines: group.rows.map(({ id, name, codes, last }) => ({
      id,
      seek: name,
      isChosen: id === chosen,
      look: (
        <span className={css['row']}>
          <b>{name}</b> {codes && <span className={css['codes']}>{codes}</span>} <small>{last}</small>
        </span>
      ),
      rubricId: id,
    })),
  }));

/** Rubrics at the left, and the one chosen whole beside them. */
export function PickPane(props: Props) {
  const { groups, chosen, shown } = props;
  const list = useId();
  const { lit, press } = usePickKeys(props);
  return (
    <div className={css['pane']}>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys of the box in it, for the list under it */}
      <div className={css['side']} onKeyDown={press}>
        {props.children({ 'aria-controls': list, 'aria-activedescendant': optionId(list, lit) })}
        {groups.length ? (
          <Options
            id={list}
            label={LABELS.rubrics}
            groups={linesOf(groups, chosen)}
            lit={lit}
            onPick={line => props.onChoose(line.rubricId)}
          />
        ) : (
          <p className={css['none']}>{props.none}</p>
        )}
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls, by the arrows too */}
      <div tabIndex={0} className={css['preview']} role="group" aria-label={LABELS.preview}>
        {shown && <RubricGrid classId={props.classId} rubric={shown} />}
      </div>
    </div>
  );
}
