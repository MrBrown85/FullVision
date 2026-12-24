import type { MouseEvent } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import { readMap } from '../../../data-api/observations.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { AddChip } from '../../../ui/AddChip.tsx';
import { Dot } from '../../../ui/Options.tsx';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import type { Spot } from '../../../ui/PickList.tsx';
import { contextName } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import { Parting, RowName } from './Chips.tsx';
import type { ListName } from './lists.tsx';
import { ContextList, LinkList, MapList, StarterList, TagList, WorkList } from './lists.tsx';
import css from './NoteDetails.module.css';
import type { Writing } from './useNote.ts';

const LINK = 'Link';

interface Opened {
  readonly name: ListName;
  readonly at: Spot;
  readonly button: HTMLElement;
}

/** The list that is open, and where: Context's under its button, the others under the whole row. */
function useOpened(focusNote: () => void) {
  const row = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const press = (name: ListName) => (event: MouseEvent<HTMLElement>) => {
    const button = event.currentTarget;
    const [on, box] = [button.getBoundingClientRect(), row.current?.getBoundingClientRect()];
    if (!box || opened?.name === name) return setOpened(null);
    const top = name === 'context' ? on.bottom - box.top + 4 : box.height + 2;
    setOpened({ name, at: { left: on.left - box.left, top }, button });
  };
  const close = (to: 'note' | 'button' | null) => {
    setOpened(null);
    if (to === 'note') focusNote();
    if (to === 'button') opened?.button.focus();
  };
  const change = (name: ListName) => setOpened(opened && { ...opened, name });
  /** Takes something off, then gives the keyboard to the button that adds one: the × that had it goes. */
  const remove = (act: () => void, adds: string) => {
    flushSync(act);
    const buttons = [...(row.current?.querySelectorAll<HTMLElement>(':scope > button') ?? [])];
    buttons.find(({ textContent }) => textContent.startsWith(`+ ${adds}`))?.focus();
  };
  return { row, opened, press, close, change, remove };
}

interface Props {
  readonly classId: ClassId;
  readonly writing: Writing;
  readonly onEditStarters: () => void;
  readonly onSaveStarter: () => void;
}

/** What goes with the note: a starter, its tags, context and links. Then its two buttons. */
export function NoteDetails(props: Props) {
  const { writing } = props;
  const { note, toggleTag } = writing;
  const lists = useOpened(writing.focus);
  const { opened, press, close, change, remove } = lists;
  const isOpen = (name: ListName) => opened?.name === name;
  const links = [...(note.assessmentId ? [] : ['work' as const]), ...(note.mapLineId ? [] : ['map' as const])];
  return (
    <div className={css['place']}>
      <div ref={lists.row} className={css['row']}>
        <AddChip name={LABELS.starter} isOpen={isOpen('starters')} onPress={press('starters')} />
        <Parting />
        <RowName>{LABELS.tags}</RowName>
        {writing.tagged.map(({ id, name, colour }) => (
          <PickedChip
            key={id}
            kind="tag"
            name={name}
            picture={<Dot colour={colour} />}
            onRemove={() => remove(() => toggleTag(id), LABELS.addTag)}
          />
        ))}
        <AddChip name={LABELS.addTag} isOpen={isOpen('tags')} onPress={press('tags')} />
        <Parting />
        <RowName>{LABELS.context}</RowName>
        <AddChip
          name={LABELS.context}
          chosen={note.context ? contextName(note.context) : undefined}
          label={note.context ? `${LABELS.context}: ${contextName(note.context)}` : LABELS.context}
          hasArrow
          isOpen={isOpen('context')}
          onPress={press('context')}
        />
        <LinkChips {...props} isOpen={isOpen} press={press} onRemove={act => remove(act, LINK)} />
        {links.length > 0 && (
          <AddChip
            name={LINK}
            hasArrow
            isOpen={isOpen('link') || isOpen('work') || isOpen('map')}
            onPress={press('link')}
          />
        )}
        <Buttons {...props} />
      </div>
      {opened && <OpenList {...props} opened={opened} links={links} onOpen={change} onClose={close} />}
    </div>
  );
}

/** The work and the competency it is linked to. */
function LinkChips(
  props: Props & {
    readonly isOpen: (name: ListName) => boolean;
    readonly press: (name: ListName) => (event: MouseEvent<HTMLElement>) => void;
    readonly onRemove: (act: () => void) => void;
  },
) {
  const { classId, writing, isOpen, press, onRemove } = props;
  const { note, assessment, set } = writing;
  const work = useDoor(() => (note.assessmentId ? readAssessment(classId, note.assessmentId) : null));
  const map = useDoor(() => readMap(classId));
  const line = map.flatMap(({ lines }) => lines).find(({ id }) => id === note.mapLineId);
  const title = work?.title || assessment?.title || 'Untitled';
  return (
    <>
      {note.assessmentId && (
        <PickedChip
          kind="link"
          name={`${LABELS.assessment}: ${title}`}
          isOpen={isOpen('work')}
          {...(!assessment && { onPress: press('work'), onRemove: () => onRemove(() => set({ assessmentId: null })) })}
        />
      )}
      {note.mapLineId && (
        <PickedChip
          kind="link"
          name={`${LABELS.competency}: ${line?.name ?? LABELS.competency}`}
          isOpen={isOpen('map')}
          onPress={press('map')}
          onRemove={() => onRemove(() => set({ mapLineId: null }))}
        />
      )}
    </>
  );
}

function Buttons({ writing, onSaveStarter }: Props) {
  const isBlank = !writing.written.draft.text.trim();
  return (
    <>
      <span className={css['space']} />
      <button type="button" className={css['save']} disabled={isBlank} onClick={onSaveStarter}>
        {LABELS.saveAsStarter}
      </button>
      <button
        type="button"
        className={css['send']}
        disabled={isBlank || !writing.who.students.length}
        aria-label="Add observation"
        onClick={writing.add}
      >
        {LABELS.add}
      </button>
    </>
  );
}

function OpenList(
  props: Props & {
    readonly opened: Opened;
    readonly links: readonly ('work' | 'map')[];
    readonly onOpen: (name: ListName) => void;
    readonly onClose: (to: 'note' | 'button' | null) => void;
  },
) {
  const { classId, writing, opened, onClose } = props;
  const list = { writing, at: opened.at, onClose };
  switch (opened.name) {
    case 'starters':
      return <StarterList {...list} onEditStarters={props.onEditStarters} />;
    case 'tags':
      return <TagList {...list} />;
    case 'context':
      return <ContextList {...list} />;
    case 'link':
      return <LinkList {...list} names={props.links} onOpen={props.onOpen} />;
    case 'work':
      return <WorkList {...list} classId={classId} />;
    case 'map':
      return <MapList {...list} classId={classId} />;
  }
}
