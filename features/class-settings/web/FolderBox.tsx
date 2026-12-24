import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import type { MapFolder } from '../../../data-api/classMap.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Switch } from '../../../ui/Switch.tsx';
import { countFolder, countSaid, countTitle } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import parts from './Parts.module.css';
import { SavedInput } from './SavedInput.tsx';
import { colourOf, Swatches } from './Swatches.tsx';
import type { MapEditor } from './useMap.ts';

/** The folders shut, until the page is reloaded. */
const shut = new Set<string>();

/** A folder of competencies: its name and colour, whether it counts as one, and what is in it. */
export function FolderBox(props: {
  readonly folder: MapFolder;
  readonly count: number;
  readonly editor: MapEditor;
  readonly isNew: boolean;
  readonly drop: ComponentProps<'div'>;
  /** Something is dragged over it, which opens it. */
  readonly isOver: boolean;
  readonly children: ReactNode;
}) {
  const { folder, editor, count, drop } = props;
  const { id, name, colour } = folder;
  const [isOpen, setIsOpen] = useState(!shut.has(id));
  const [isColouring, setIsColouring] = useState(false);
  const open = (to: boolean) => {
    if (to) shut.delete(id);
    else shut.add(id);
    setIsOpen(to);
  };
  return (
    <div role="group" className={css['folder']} aria-label={name} {...drop}>
      <div className={css['folderHead']}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-label={`${LABELS.folder}: ${name}`}
          onClick={() => open(!isOpen)}
        >
          <Icon name={isOpen ? 'chevron' : 'next'} />
        </button>
        <Dot folder={folder} isOpen={isColouring} onOpen={setIsColouring} />
        <FolderName folder={folder} editor={editor} isNew={props.isNew} />
        <span className={css['count']}>{countSaid(count)}</span>
        {editor.map.areFoldersOne && <CountsAsOne folder={folder} editor={editor} />}
        <DeleteFolder folder={folder} editor={editor} />
      </div>
      {isColouring && (
        <div className={css['rows']}>
          <Swatches
            label={LABELS.colour}
            chosen={colour}
            onChoose={to => editor.save([{ kind: 'folder', id, to: { colour: to } }])}
          />
        </div>
      )}
      {(isOpen || props.isOver) && <div className={css['rows']}>{props.children}</div>}
    </div>
  );
}

const DeleteFolder = ({ folder, editor }: { readonly folder: MapFolder; readonly editor: MapEditor }) => (
  <button
    type="button"
    aria-label={`${LABELS.deleteFolder}: ${folder.name}`}
    title={LABELS.deleteFolder}
    onClick={() => void editor.dropFolder(folder).catch(reportError)}
  >
    ✕
  </button>
);

function CountsAsOne({ folder, editor }: { readonly folder: MapFolder; readonly editor: MapEditor }) {
  const setOne = (to: boolean) => {
    const changes = countFolder(editor.map, folder, to);
    editor.change(changes, countTitle(editor.map, folder, to, changes)).catch(reportError);
  };
  return (
    <span className={css['one']}>
      {LABELS.countsAsOne}
      <Switch label={`${folder.name} ${LABELS.countsAsOne}`} isOn={folder.isOne} onChange={setOne} />
    </span>
  );
}

function FolderName(props: { readonly folder: MapFolder; readonly editor: MapEditor; readonly isNew: boolean }) {
  const { folder, editor, isNew } = props;
  const { id } = folder;
  return (
    <SavedInput
      about={`class-settings|folder|${id}`}
      label={LABELS.folderName}
      className={`${parts['input']} ${css['name']}`}
      text={folder.name}
      isFirst={isNew}
      save={text => {
        if (text.trim()) editor.save([{ kind: 'folder', id, to: { name: text.trim() } }]);
        return undefined;
      }}
    />
  );
}

const Dot = (props: {
  readonly folder: MapFolder;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}) => (
  <button
    type="button"
    className={css['dot']}
    style={colourOf(props.folder.colour)}
    aria-label={`${LABELS.colour}: ${props.folder.name}`}
    aria-expanded={props.isOpen}
    onClick={() => props.onOpen(!props.isOpen)}
  />
);
