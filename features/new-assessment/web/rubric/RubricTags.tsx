import type { RefObject } from 'react';
import { useRef } from 'react';
import { readChoosable } from '../../../../data-api/choosable.ts';
import { readCompetencies } from '../../../../data-api/competencies.ts';
import type { ClassId, LinkedTagId, RowId } from '../../../../data-api/ids.ts';
import { toLinkedTagId } from '../../../../data-api/ids.ts';
import { wordsFor } from '../../../../data-api/levelWording.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { PickedChip } from '../../../../ui/PickedChip.tsx';
import { PickList } from '../../../../ui/PickList.tsx';
import { foldersShown } from '../../model/choosing.ts';
import { LABELS } from '../../model/labels.ts';
import { tagsTaken, withCompetencyRow, withTag } from '../../model/rubricEdit.ts';
import css from './Editor.module.css';
import { opensUp, useEditing } from './editing.ts';

/** The competencies a row scores, or with `rowId` null the whole rubric does. */
export function RubricTags(props: {
  readonly classId: ClassId;
  readonly rowId: RowId | null;
  readonly tagIds: readonly LinkedTagId[];
}) {
  const { rowId, tagIds } = props;
  const { change, open, setOpen } = useEditing();
  const all = useDoor(() => readChoosable(props.classId));
  const isOpen = open?.what === 'tags' && open.id === rowId;
  const button = useRef<HTMLButtonElement>(null);
  return (
    <span className={css['tags']}>
      {all
        .filter(({ storedAs }) => tagIds.includes(storedAs))
        .map(({ id, code, name, storedAs }) => (
          <PickedChip
            key={id}
            kind="tag"
            name={`${code} ${name}`}
            onRemove={() => change(now => withTag(now, rowId, storedAs, false))}
          />
        ))}
      <span className={css['anchor']}>
        <button
          ref={button}
          type="button"
          className={css['link']}
          aria-expanded={isOpen}
          onClick={({ currentTarget }) =>
            setOpen(isOpen ? null : { what: 'tags', id: rowId, isUp: opensUp(currentTarget) })
          }
        >
          {LABELS.addCompetency}
        </button>
        {isOpen && <TagPicker rowId={rowId} button={button} />}
      </span>
    </span>
  );
}

const WIDTH = 300;

/** Finds one by its code or words. One the whole rubric scores is on no row, and one on a row is not on the whole. */
export function TagPicker(props: {
  readonly rowId: RowId | 'new' | null;
  /** Escape gives the keyboard back to it. */
  readonly button: RefObject<HTMLButtonElement | null>;
}) {
  const { rowId, button } = props;
  const { classId, rubric, change, open, setOpen } = useEditing();
  const isUp = open?.what === 'tags' && open.isUp;
  const all = useDoor(() => readChoosable(classId));
  const inFolders = useDoor(() => readCompetencies(classId));
  const taken = rowId === 'new' ? rubric.tagIds : tagsTaken(rubric, rowId);
  const free = all.filter(({ storedAs }) => !taken.includes(storedAs));
  const groups = foldersShown(inFolders, free, '').map(({ name, competencies }) => ({
    name,
    lines: competencies.map(({ code, name: short, wording, storedAs }) => ({
      id: storedAs,
      seek: `${code} ${short} ${wording}`,
      look: (
        <span>
          <b>{code}</b> {short}
        </span>
      ),
      short: short || code,
    })),
  }));
  const pick = (id: string, name: string) => {
    const tagId = toLinkedTagId(id);
    if (rowId === 'new') change(now => withCompetencyRow(now, { tagId, name, words: wordsFor(classId, tagId) }));
    else change(now => withTag(now, rowId, tagId, true));
    setOpen(null);
  };
  return (
    <PickList
      label={LABELS.competencies}
      at={isUp ? { left: 0, bottom: 24 } : { left: 0, top: 24 }}
      width={WIDTH}
      groups={groups}
      search={LABELS.findExample}
      onPick={line => pick(line.id, line.short)}
      none={LABELS.noMatch}
      onClose={isByKey => {
        setOpen(null);
        if (isByKey) button.current?.focus();
      }}
    />
  );
}
