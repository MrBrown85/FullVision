import { useEffect, useRef, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { readChoosable } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { ChoosingFolder } from '../model/choosing.ts';
import { chosenWords, foldersShown, withTicked } from '../model/choosing.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChooseCompetencies.module.css';

/** Ticks the class's competencies in a window. Done keeps the ticks; Cancel and Escape leave them as they were. */
export function ChooseCompetencies(props: {
  readonly classId: ClassId;
  readonly chosen: readonly CompetencyId[];
  readonly onDone: (chosen: readonly CompetencyId[]) => void;
  readonly onCancel: () => void;
}) {
  const all = useDoor(() => readChoosable(props.classId));
  const inFolders = useDoor(() => readCompetencies(props.classId));
  const [chosen, setChosen] = useState(props.chosen);
  const [search, setSearch] = useState('');
  const folders = foldersShown(inFolders, all, search);
  const toggle = (ids: readonly CompetencyId[]) => setChosen(withTicked(chosen, ids));
  const first = search.trim() && folders[0]?.shown[0];
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen
      isKeyboardDismissDisabled={search !== ''}
      onOpenChange={props.onCancel}
    >
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              {LABELS.chooseTitle}
            </Heading>
            <span role="status" className={css['count']}>
              {chosenWords(chosen.length)}
            </span>
            <Find text={search} onType={setSearch} onEnter={() => first && toggle([first.id])} />
          </header>
          <div className={css['list']}>
            {folders.map(folder => (
              <Folder key={folder.id ?? ''} folder={folder} chosen={chosen} onToggle={toggle} />
            ))}
            {!folders.length && <p className={css['none']}>{LABELS.noMatch}</p>}
          </div>
          <footer className={css['foot']}>
            <button type="button" className={css['cancel']} onClick={props.onCancel}>
              Cancel
            </button>
            <button type="button" className={css['done']} onClick={() => props.onDone(chosen)}>
              {LABELS.done}
            </button>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** The keyboard starts here. Enter ticks the first one found. */
function Find(props: { readonly text: string; readonly onType: (text: string) => void; readonly onEnter: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector('input')?.focus(), []);
  return (
    <form
      ref={form}
      className={css['find']}
      onSubmit={event => {
        event.preventDefault();
        props.onEnter();
      }}
    >
      <SearchBox
        label={LABELS.findCompetency}
        placeholder={LABELS.findExample}
        clearLabel={LABELS.clearSearch}
        text={props.text}
        onType={props.onType}
      />
    </form>
  );
}

/** A folder's own tick is for those of it on screen: a search never ticks one it hides. */
function Folder(props: {
  readonly folder: ChoosingFolder;
  readonly chosen: readonly CompetencyId[];
  readonly onToggle: (ids: readonly CompetencyId[]) => void;
}) {
  const { chosen, onToggle } = props;
  const { name, shown } = props.folder;
  const ids = shown.map(({ id }) => id);
  const on = ids.filter(id => chosen.includes(id)).length;
  return (
    <fieldset className={css['folder']}>
      <legend className={css['folderName']}>
        <label>
          <input
            type="checkbox"
            ref={box => {
              if (box) box.indeterminate = on > 0 && on < ids.length;
            }}
            checked={on === ids.length}
            onChange={() => onToggle(ids)}
          />
          {name}
        </label>
      </legend>
      {shown.map(({ id, code, name: short, wording, colour }) => (
        <label key={id} className={css['competency']} style={{ borderLeftColor: colour }}>
          <input type="checkbox" checked={chosen.includes(id)} onChange={() => onToggle([id])} />
          <b>{code}</b>
          <span>
            {short} {wording !== short && <span className={css['wording']}>{wording}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
