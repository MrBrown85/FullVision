import type { ReactNode } from 'react';
import { useState } from 'react';
import type { ModuleId } from '../../../data-api/ids.ts';
import { toModuleId } from '../../../data-api/ids.ts';
import {
  colourModule,
  deleteModule,
  moveModule,
  readModuleColours,
  renameModule,
} from '../../../data-api/workOrder.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { UNGROUPED } from '../model/asked.ts';
import { askDeleteModule } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkFolder } from '../model/list.ts';
import css from './Assignments.module.css';
import { usePage } from './pageContext.ts';
import type { Moving } from './useMoving.ts';

/** A module's work under its name, tinted its colour, which the styles take as the folder's own text colour. Work in no
    module is under a plain heading. */
export function Folder(props: {
  readonly folder: WorkFolder;
  /** Where it is among the modules, from 0, and how many there are. */
  readonly place: number;
  readonly count: number;
  readonly moving: Moving;
  /** Just made: its name is ready to type over. */
  readonly isNew: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}) {
  const { folder, moving, place } = props;
  const { isNarrowed } = usePage();
  const { key, colour, isOpen, cards, hint } = folder;
  const isUngrouped = key === UNGROUPED;
  const look = isUngrouped ? (cards.length ? 'plain' : 'none') : 'tinted';
  const landing = moving.landing?.on === key ? moving.landing.how : undefined;
  return (
    <section
      className={css['folder']}
      data-look={look}
      data-folder={key}
      data-landing={landing}
      data-moved={(moving.moved?.what === 'module' && moving.moved.id === key) || undefined}
      style={{ color: colour || undefined }}
    >
      <h2 className={css['head']}>
        {!isUngrouped && !isNarrowed && (
          <span className={css['grip']} title={LABELS.drag} {...moving.gripOf({ what: 'module', id: toModuleId(key) })}>
            ⠿
          </span>
        )}
        <Toggle folder={folder} isUngrouped={isUngrouped} onPress={props.onPress} />
        {!isUngrouped && (
          <ModuleHead folder={folder} id={toModuleId(key)} place={place} count={props.count} isNew={props.isNew} />
        )}
      </h2>
      {isOpen && cards.length > 0 && <div className={css['cards']}>{props.children}</div>}
      {isOpen && hint && <p className={css['hint']}>{hint}</p>}
    </section>
  );
}

/** Opens and closes the folder, from anywhere in its heading. A module's name is a box beside it. */
const Toggle = (props: {
  readonly folder: WorkFolder;
  readonly isUngrouped: boolean;
  readonly onPress: () => void;
}) => {
  const { name, count, isOpen } = props.folder;
  return (
    <button
      type="button"
      className={css['toggle']}
      aria-expanded={isOpen}
      aria-label={[name, count].filter(Boolean).join(', ')}
      onClick={props.onPress}
    >
      <Icon name="chevron" />
      {props.isUngrouped && <span className={css['name']}>{name}</span>}
      {props.isUngrouped && count && <span className={css['count']}>{count}</span>}
    </button>
  );
};

/** A module's colour, its name to type over, how many are in it, and its ⋯. */
function ModuleHead(props: {
  readonly folder: WorkFolder;
  readonly id: ModuleId;
  readonly place: number;
  readonly count: number;
  readonly isNew: boolean;
}) {
  const { folder, id, place, count } = props;
  const { classId, isNarrowed, ask } = usePage();
  const remove = async () => {
    if (await ask(askDeleteModule(classId, id))) deleteModule(classId, id);
  };
  const moves = [
    ...(place > 0 ? [{ name: LABELS.moveUp, onChoose: () => moveModule(classId, id, place - 1) }] : []),
    ...(place < count - 1 ? [{ name: LABELS.moveDown, onChoose: () => moveModule(classId, id, place + 1) }] : []),
  ];
  return (
    <>
      <Colour id={id} colour={folder.colour} />
      <ModuleName key={folder.name} id={id} name={folder.name} isNew={props.isNew} />
      {folder.count && <span className={css['count']}>{folder.count}</span>}
      <span className={css['folderMore']}>
        <ActionMenu
          label={`More for ${folder.name}`}
          actions={[
            ...(isNarrowed ? [] : moves),
            { name: LABELS.deleteModule, isDanger: true, onChoose: () => void remove().catch(reportError) },
          ]}
        >
          <Icon name="more" />
        </ActionMenu>
      </span>
    </>
  );
}

/** It saves on Enter, or when it is left. Escape, or an empty name, puts the old one back. */
function ModuleName({ id, name, isNew }: { readonly id: ModuleId; readonly name: string; readonly isNew: boolean }) {
  const { classId } = usePage();
  const [typed, setTyped] = useState(name);
  return (
    <input
      className={css['nameBox']}
      aria-label={LABELS.moduleName}
      title={name}
      size={Math.max(4, typed.length)}
      spellCheck={false}
      autoComplete="off"
      ref={box => {
        if (isNew && box && document.activeElement !== box) {
          box.focus();
          box.select();
        }
      }}
      value={typed}
      onChange={({ target }) => setTyped(target.value)}
      onBlur={() => setTyped(renameModule(classId, id, typed))}
      onKeyDown={({ key, currentTarget }) => {
        if (key === 'Escape') {
          setTyped(name);
          requestAnimationFrame(() => currentTarget.blur());
        } else if (key === 'Enter') currentTarget.blur();
      }}
    />
  );
}

/** Its colour opens a small set to choose from. */
function Colour({ id, colour }: { readonly id: ModuleId; readonly colour: string }) {
  const { classId } = usePage();
  const [isOpen, setOpen] = useState(false);
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape and leaving, from the buttons inside it
    <span
      className={css['colours']}
      onBlur={({ relatedTarget, currentTarget }) => !currentTarget.contains(relatedTarget) && setOpen(false)}
      onKeyDown={({ key }) => key === 'Escape' && setOpen(false)}
    >
      <button
        type="button"
        className={css['colour']}
        style={{ background: colour }}
        aria-label={LABELS.changeColour}
        title={LABELS.changeColour}
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      />
      {isOpen && (
        <span className={css['swatches']} role="group" aria-label={LABELS.changeColour}>
          {readModuleColours().map((each, at) => (
            <button
              key={each}
              type="button"
              style={{ background: each }}
              aria-label={`Colour ${at + 1}`}
              aria-pressed={each === colour}
              onClick={() => {
                colourModule(classId, id, each);
                setOpen(false);
              }}
            />
          ))}
        </span>
      )}
    </span>
  );
}
