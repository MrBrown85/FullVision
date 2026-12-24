import type { MouseEvent } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { ClassId, TagId } from '../../../data-api/ids.ts';
import type { NewStarter } from '../../../data-api/observations.ts';
import { addTag, readTags, toTag } from '../../../data-api/observations.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Spot } from '../../../ui/PickList.tsx';
import { AddChip } from '../../../ui/AddChip.tsx';
import { Dot } from '../../../ui/Options.tsx';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import { toggled } from '../model/filters.ts';
import { contextName } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { Parting, RowName } from './Chips.tsx';
import { ContextList, TagList } from './lists.tsx';
import css from './NoteDetails.module.css';

interface Props {
  readonly classId: ClassId;
  readonly note: ClassObservation;
  readonly now: NewStarter;
  readonly set: (more: Partial<NewStarter>) => void;
}

type Name = 'tags' | 'context';

/** The tags and the context of a note open to edit. One from a reflection keeps its context, so it says that instead. */
export function EditRow({ classId, note, now, set }: Props) {
  const groups = useDoor(() => readTags(classId));
  const row = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<{ readonly name: Name; readonly button: HTMLElement; readonly at: Spot } | null>(
    null,
  );
  const toggleTag = (id: TagId) => set({ tagIds: toggled(now.tagIds, id) });
  const makeTag = (name: string) => {
    const id = addTag(classId, name);
    if (id) set({ tagIds: [...new Set([...now.tagIds, id])] });
  };
  const press = (name: Name) => (event: MouseEvent<HTMLElement>) => {
    const button = event.currentTarget;
    setOpened(opened?.name === name ? null : { name, button, at: placeOf(row.current, button) });
  };
  const close = (to: 'note' | 'button' | null) => {
    setOpened(null);
    if (to) opened?.button.focus();
  };
  const remove = (id: TagId) => {
    flushSync(() => toggleTag(id));
    row.current?.querySelector<HTMLElement>(':scope > [aria-haspopup]')?.focus(); // the × that had the keyboard goes
  };
  const writing = { groups, note: now, toggleTag, makeTag, set };
  return (
    <div className={css['place']}>
      <div ref={row} className={css['row']}>
        <RowName>{LABELS.tags}</RowName>
        {now.tagIds.map(toTag).map(({ id, name, colour }) => (
          <PickedChip key={id} kind="tag" name={name} picture={<Dot colour={colour} />} onRemove={() => remove(id)} />
        ))}
        <AddChip name={LABELS.addTag} isOpen={opened?.name === 'tags'} onPress={press('tags')} />
        <Parting />
        <Context note={note} now={now} isOpen={opened?.name === 'context'} onPress={press('context')} />
      </div>
      {opened?.name === 'tags' && <TagList staysOpen at={opened.at} onClose={close} writing={writing} />}
      {opened?.name === 'context' && <ContextList at={opened.at} onClose={close} writing={writing} />}
    </div>
  );
}

function placeOf(row: HTMLElement | null, button: HTMLElement): Spot {
  if (!row) return { left: 0, top: 0 };
  const [on, box] = [button.getBoundingClientRect(), row.getBoundingClientRect()];
  return { left: on.left - box.left, bottom: box.bottom - on.top + 4 };
}

function Context(
  props: Pick<Props, 'note' | 'now'> & {
    readonly isOpen: boolean;
    readonly onPress: (event: MouseEvent<HTMLButtonElement>) => void;
  },
) {
  if (props.note.isFromReflection) return <span>{LABELS.fromReflection}</span>;
  const { context } = props.now;
  return (
    <>
      <RowName>{LABELS.context}</RowName>
      <AddChip
        name={LABELS.context}
        chosen={context ? contextName(context) : undefined}
        label={context ? `${LABELS.context}: ${contextName(context)}` : LABELS.context}
        hasArrow
        isOpen={props.isOpen}
        onPress={props.onPress}
      />
    </>
  );
}
