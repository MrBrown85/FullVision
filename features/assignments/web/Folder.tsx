import type { ReactNode } from 'react';
import { useRef } from 'react';
import type { ModuleId } from '../../../data-api/ids.ts';
import { toModuleId } from '../../../data-api/ids.ts';
import { deleteModule, moveModule, renameModule } from '../../../data-api/workOrder.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { UNGROUPED } from '../model/asked.ts';
import { askDeleteModule } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkFolder } from '../model/list.ts';
import css from './Assignments.module.css';
import { ModuleColour } from './ModuleColour.tsx';
import { usePage } from './pageContext.ts';
import { useFold } from './useFold.ts';
import type { Moving } from './useMoving.ts';
import { useTypedBox } from './useTypedBox.ts';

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
  const { key, colour, isOpen, cards } = folder;
  const whole = useRef<HTMLElement>(null);
  const press = useFold(whole, isOpen, props.onPress);
  const isUngrouped = key === UNGROUPED;
  const look = isUngrouped ? (cards.length ? 'plain' : 'none') : 'tinted';
  const landing = moving.landing?.on === key ? moving.landing.how : undefined;
  return (
    <section
      ref={whole}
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
        <Toggle folder={folder} isUngrouped={isUngrouped} onPress={press} />
        {!isUngrouped && (
          <ModuleHead folder={folder} id={toModuleId(key)} place={place} count={props.count} isNew={props.isNew} />
        )}
      </h2>
      {isOpen && <Inside folder={folder}>{props.children}</Inside>}
    </section>
  );
}

/** Its cards, or what it says with none. */
function Inside({ folder, children }: { readonly folder: WorkFolder; readonly children: ReactNode }) {
  if (folder.cards.length > 0)
    return (
      <div data-inside className={css['cards']}>
        {children}
      </div>
    );
  return (
    folder.hint && (
      <p data-inside className={css['hint']}>
        {folder.hint}
      </p>
    )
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
    ...(place > 0
      ? [{ name: LABELS.moveUp, icon: 'arrowUp' as const, onChoose: () => moveModule(classId, id, place - 1) }]
      : []),
    ...(place < count - 1
      ? [{ name: LABELS.moveDown, icon: 'arrowDown' as const, onChoose: () => moveModule(classId, id, place + 1) }]
      : []),
  ];
  return (
    <>
      <ModuleColour id={id} colour={folder.colour} />
      <ModuleName id={id} name={folder.name} isNew={props.isNew} />
      {folder.count && <span className={css['count']}>{folder.count}</span>}
      <span className={css['folderMore']}>
        <ActionMenu
          label={`More for ${folder.name}`}
          actions={[
            ...(isNarrowed ? [] : moves),
            {
              name: LABELS.deleteModule,
              icon: 'trash',
              isDanger: true,
              onChoose: () => void remove().catch(reportError),
            },
          ]}
        />
      </span>
    </>
  );
}

/** It saves on Enter, or when it is left, by Back too. Escape, or an empty name, puts the old one back. */
function ModuleName({ id, name, isNew }: { readonly id: ModuleId; readonly name: string; readonly isNew: boolean }) {
  const { classId } = usePage();
  const box = useTypedBox(id, name, typed => renameModule(classId, id, typed));
  return (
    <input
      className={css['nameBox']}
      aria-label={LABELS.moduleName}
      title={name}
      size={Math.max(4, box.value.length)}
      spellCheck={false}
      autoComplete="off"
      ref={input => {
        if (isNew && input && document.activeElement !== input) {
          input.focus();
          input.select();
        }
      }}
      value={box.value}
      onChange={box.onChange}
      onBlur={box.onBlur}
      onKeyDown={({ key, currentTarget }) => {
        if (key === 'Escape') {
          box.drop();
          requestAnimationFrame(() => currentTarget.blur());
        } else if (key === 'Enter') currentTarget.blur();
      }}
    />
  );
}
