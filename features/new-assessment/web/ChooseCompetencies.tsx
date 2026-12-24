import { useState } from 'react';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ChoosingView, CompetencyMore } from '../../../data-api/competencyUse.ts';
import { readChoosingView, readCompetencyMore, setChoosingView } from '../../../data-api/competencyUse.ts';
import type { AssessmentId, ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { folderTick, toggleFolder } from '../../../data-api/ticks.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { ChoosingFolder } from '../model/choosing.ts';
import { chosenWords, foldersShown } from '../model/choosing.ts';
import { LABELS } from '../model/labels.ts';
import css from './ChooseCompetencies.module.css';
import { Codes } from './Codes.tsx';
import { FolderName } from './FolderName.tsx';

type Toggle = (folder: Parameters<typeof toggleFolder>[0]) => void;

interface Props {
  readonly classId: ClassId;
  /** Work that isn't counted among what scores each. */
  readonly but: readonly AssessmentId[];
  readonly chosen: readonly CompetencyId[];
  /** With what is ticked, or null to leave it as it was. */
  readonly onClose: (chosen: readonly CompetencyId[] | null) => void;
}

function useChoosing(props: Props) {
  const all = useDoor(() => readChoosable(props.classId));
  const inFolders = useDoor(() => readCompetencies(props.classId));
  const more = useDoor(() => readCompetencyMore(props.classId, props.but));
  const [ticked, setChosen] = useState(props.chosen);
  const [search, setSearch] = useState('');
  const chosen = ticked.filter(id => all.some(competency => competency.id === id));
  const folders = foldersShown(inFolders, all, search, more);
  const toggle: Toggle = folder => setChosen(toggleFolder(folder, chosen));
  return { more, chosen, search, setSearch, folders, toggle };
}

/** Ticks the class's competencies in a window, as a list or as codes. Done keeps the ticks; Cancel and Escape leave them
    as they were. */
export function ChooseCompetencies(props: Props) {
  const choosing = useChoosing(props);
  const { more, chosen, search, folders, toggle } = choosing;
  const view = useDoor(readChoosingView);
  return (
    <Box
      wide={720}
      title={LABELS.chooseCompetencies}
      keepsClicks
      mustAnswer={search !== ''} // Escape clears the search first
      head={<Head choosing={choosing} view={view} />}
      onClose={() => props.onClose(null)}
    >
      {view === 'codes' && folders.length ? (
        <Codes folders={folders} chosen={chosen} more={more} onToggle={toggle} />
      ) : (
        <div className={css['list']}>
          {folders.map(folder => (
            <Folder key={folder.id ?? ''} folder={folder} chosen={chosen} more={more} onToggle={toggle} />
          ))}
          {!folders.length && <p className={css['none']}>{LABELS.noMatch}</p>}
        </div>
      )}
      <Answers yes={LABELS.done} no={SHARED.cancel} onAnswer={isDone => props.onClose(isDone ? chosen : null)} />
    </Box>
  );
}

function Head(props: { readonly choosing: ReturnType<typeof useChoosing>; readonly view: ChoosingView }) {
  const { chosen, search, setSearch, folders, toggle } = props.choosing;
  const first = search.trim() && folders[0]?.competencies[0];
  return (
    <>
      <span role="status" className={css['count']}>
        {chosenWords(chosen.length)}
      </span>
      <Segments
        label={LABELS.choosingView}
        kind="toggles"
        segments={[
          { id: 'list', name: LABELS.asList },
          { id: 'codes', name: LABELS.asCodes },
        ]}
        chosen={props.view}
        onChoose={setChoosingView}
      />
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
}

/** A folder's own tick is for those of it on screen: a search never ticks one it hides. */
function Folder(props: {
  readonly folder: ChoosingFolder;
  readonly chosen: readonly CompetencyId[];
  readonly more: readonly CompetencyMore[];
  readonly onToggle: Toggle;
}) {
  const { folder, chosen, onToggle } = props;
  return (
    <>
      {folder.course && <h3 className={css['course']}>{folder.course}</h3>}
      <fieldset className={css['folder']}>
        <legend className={css['folderName']}>
          <FolderName folder={folder} tick={folderTick(folder, chosen)} onToggle={() => onToggle(folder)} />
        </legend>
        {folder.competencies.map(({ id, code, name: short, wording, colour }) => (
          <div key={id} className={css['line']} style={{ borderLeftColor: colour }}>
            <label className={css['competency']}>
              <input
                type="checkbox"
                checked={chosen.includes(id)}
                onChange={() => onToggle({ competencies: [{ id }] })}
              />
              <b>{code}</b>
              <span>
                {short} {wording !== short && <span className={css['wording']}>{wording}</span>}
              </span>
            </label>
            <Statements lines={props.more.find(each => each.id === id)?.statements ?? []} />
          </div>
        ))}
      </fieldset>
    </>
  );
}

const Statements = ({ lines }: { readonly lines: readonly string[] }) =>
  lines.length > 0 && (
    <details className={css['statements']}>
      <summary>{LABELS.iCan}</summary>
      <ul>
        {lines.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
