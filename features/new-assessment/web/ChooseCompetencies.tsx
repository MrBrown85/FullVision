import { useState } from 'react';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { readChoosable } from '../../../data-api/newAssessment.ts';
import { folderTick, toggleFolder } from '../../../data-api/ticks.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import button from '../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import type { ChoosingFolder } from '../model/choosing.ts';
import { chosenWords, foldersShown } from '../model/choosing.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChooseCompetencies.module.css';

type Toggle = (folder: Parameters<typeof toggleFolder>[0]) => void;

/** Ticks the class's competencies in a window. Done keeps the ticks; Cancel and Escape leave them as they were. */
export function ChooseCompetencies(props: {
  readonly classId: ClassId;
  readonly chosen: readonly CompetencyId[];
  readonly onDone: (chosen: readonly CompetencyId[]) => void;
  readonly onCancel: () => void;
}) {
  const all = useDoor(() => readChoosable(props.classId));
  const inFolders = useDoor(() => readCompetencies(props.classId));
  const [ticked, setChosen] = useState(props.chosen);
  const chosen = ticked.filter(id => all.some(competency => competency.id === id));
  const [search, setSearch] = useState('');
  const folders = foldersShown(inFolders, all, search);
  const toggle: Toggle = folder => setChosen(toggleFolder(folder, chosen));
  const first = search.trim() && folders[0]?.competencies[0];
  const head = (
    <>
      <span role="status" className={css['count']}>
        {chosenWords(chosen.length)}
      </span>
      <SearchBox
        label={LABELS.findCompetency}
        placeholder={LABELS.findExample}
        clearLabel={LABELS.clearSearch}
        text={search}
        onType={setSearch}
        isFirst
        onEnter={() => first && toggle({ competencies: [first] })}
      />
    </>
  );
  return (
    <Box
      wide={720}
      title={LABELS.chooseCompetencies}
      keepsClicks
      mustAnswer={search !== ''} // Escape clears the search first
      head={head}
      onClose={props.onCancel}
    >
      <div className={css['list']}>
        {folders.map(folder => (
          <Folder key={folder.id ?? ''} folder={folder} chosen={chosen} onToggle={toggle} />
        ))}
        {!folders.length && <p className={css['none']}>{LABELS.noMatch}</p>}
      </div>
      <Buttons onCancel={props.onCancel} onDone={() => props.onDone(chosen)} />
    </Box>
  );
}

const Buttons = (props: { readonly onCancel: () => void; readonly onDone: () => void }) => (
  <Foot>
    <button type="button" className={button['outline']} onClick={props.onCancel}>
      {SHARED.cancel}
    </button>
    <button type="button" className={button['main']} onClick={props.onDone}>
      {LABELS.done}
    </button>
  </Foot>
);

/** A folder's own tick is for those of it on screen: a search never ticks one it hides. */
function Folder(props: {
  readonly folder: ChoosingFolder;
  readonly chosen: readonly CompetencyId[];
  readonly onToggle: Toggle;
}) {
  const { chosen, onToggle } = props;
  const { name, competencies } = props.folder;
  const tick = folderTick(props.folder, chosen);
  return (
    <fieldset className={css['folder']}>
      <legend className={css['folderName']}>
        <label>
          <input
            type="checkbox"
            ref={box => {
              if (box) box.indeterminate = tick === 'some';
            }}
            checked={tick === 'all'}
            onChange={() => onToggle(props.folder)}
          />
          {name}
        </label>
      </legend>
      {competencies.map(({ id, code, name: short, wording, colour }) => (
        <label key={id} className={css['competency']} style={{ borderLeftColor: colour }}>
          <input type="checkbox" checked={chosen.includes(id)} onChange={() => onToggle({ competencies: [{ id }] })} />
          <b>{code}</b>
          <span>
            {short} {wording !== short && <span className={css['wording']}>{wording}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
