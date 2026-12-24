import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { CompetencyMore } from '../../../data-api/competencyUse.ts';
import type { CompetencyId } from '../../../data-api/ids.ts';
import { folderTick } from '../../../data-api/ticks.ts';
import type { ChoosingFolder } from '../model/choosing.ts';
import { LABELS } from '../model/labels.ts';
import { folderTip } from '../model/tips.ts';
import css from './Codes.module.css';
import { FolderName } from './FolderName.tsx';
import { Tip } from './Tip.tsx';

/** Every competency as a chip to press, in its folder, with the whole of the one pointed at in a box under them. The
    arrows move between them. */
export function Codes(props: {
  readonly folders: readonly ChoosingFolder[];
  readonly chosen: readonly CompetencyId[];
  readonly more: readonly CompetencyMore[];
  readonly onToggle: (folder: Pick<ChoosingFolder, 'competencies'>) => void;
}) {
  const { folders, chosen, more, onToggle } = props;
  const [at, setAt] = useState<CompetencyId | null>(null);
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const chips = [...event.currentTarget.querySelectorAll<HTMLElement>('[aria-pressed]')];
    const from = chips.findIndex(chip => chip === document.activeElement);
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (from < 0 || !by) return;
    event.preventDefault();
    chips[from + by]?.focus();
  };
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the arrows, wherever in it the keyboard is */}
      <div className={css['codes']} onKeyDown={move}>
        {folders.map(folder => (
          <div key={folder.id ?? ''} className={css['folder']}>
            {folder.course && <h3 className={css['course']}>{folder.course}</h3>}
            <Tip words={() => folderTip(folder, more)}>
              <FolderName folder={folder} tick={folderTick(folder, chosen)} onToggle={() => onToggle(folder)} />
            </Tip>
            <div className={css['chips']}>
              {folder.competencies.map(one => (
                <button
                  key={one.id}
                  type="button"
                  className={css['code']}
                  aria-pressed={chosen.includes(one.id)}
                  onPointerEnter={() => setAt(one.id)}
                  onFocus={() => setAt(one.id)}
                  onClick={() => onToggle({ competencies: [one] })}
                >
                  <b>{one.code}</b> {one.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Whole folders={folders} more={more} id={at} />
    </>
  );
}

function Whole(props: {
  readonly folders: readonly ChoosingFolder[];
  readonly more: readonly CompetencyMore[];
  readonly id: CompetencyId | null;
}) {
  const { folders, id } = props;
  const folder = folders.find(({ competencies }) => competencies.some(one => one.id === id));
  const one = folder?.competencies.find(each => each.id === id);
  const more = props.more.find(each => each.id === id);
  if (!one)
    return (
      <div className={css['whole']} aria-live="polite">
        {LABELS.pointAt}
      </div>
    );
  return (
    <div className={css['whole']} aria-live="polite">
      <p className={css['head']}>
        <b>
          {one.code} {one.name}
        </b>
        <span>{folder?.name}</span>
        <span>Scored {more?.use.count ?? 0}× this year</span>
      </p>
      <p>{one.wording}</p>
      {more && more.statements.length > 0 && (
        <>
          <b>{LABELS.iCan}</b>
          <ul>
            {more.statements.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
