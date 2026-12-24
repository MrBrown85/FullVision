import { useState } from 'react';
import type { ClassMap } from '../../../data-api/classMap.ts';
import type { CompetencyId, FolderId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import parts from './Parts.module.css';
import type { MapEditor } from './useMap.ts';

/** The list as tick boxes, to move or remove several at once. */
export function SelectCompetencies({ editor, onDone }: { readonly editor: MapEditor; readonly onDone: () => void }) {
  const { map } = editor;
  const [ticked, setTicked] = useState<readonly CompetencyId[]>([]);
  const chosen = map.competencies.filter(({ id }) => ticked.includes(id));
  const remove = async () => {
    if (await editor.remove(chosen)) setTicked([]);
  };
  return (
    <div>
      <div className={parts['between']}>
        <div className={parts['row']}>
          <strong role="status">
            {chosen.length} {LABELS.selected}
          </strong>
          <button
            type="button"
            className={parts['link']}
            onClick={() => setTicked(map.competencies.map(({ id }) => id))}
          >
            {LABELS.selectAll}
          </button>
        </div>
        <div className={parts['row']}>
          {map.folders.length > 0 && <MoveTo editor={editor} ids={chosen.map(({ id }) => id)} />}
          <button
            type="button"
            className={parts['outline']}
            disabled={!chosen.length}
            onClick={() => void remove().catch(reportError)}
          >
            {LABELS.removeMany}
          </button>
          <button type="button" className={parts['main']} onClick={onDone}>
            {LABELS.done}
          </button>
        </div>
      </div>
      <Ticks {...{ map, ticked }} onTick={setTicked} />
    </div>
  );
}

function Ticks(props: {
  readonly map: ClassMap;
  readonly ticked: readonly CompetencyId[];
  readonly onTick: (ticked: readonly CompetencyId[]) => void;
}) {
  const { map, ticked, onTick } = props;
  return (
    <div className={css['list']}>
      {map.competencies.map(({ id, code, name }) => (
        <label key={id} className={css['pick']} data-on={ticked.includes(id) || undefined}>
          <input
            type="checkbox"
            checked={ticked.includes(id)}
            onChange={event => onTick(event.target.checked ? [...ticked, id] : ticked.filter(each => each !== id))}
          />
          <span className={css['code']}>{code}</span>
          {name}
        </label>
      ))}
    </div>
  );
}

function MoveTo({ editor, ids }: { readonly editor: MapEditor; readonly ids: readonly CompetencyId[] }) {
  const move = (folder: FolderId | null) => {
    if (ids.length) editor.change([{ kind: 'place', ids, folder, before: null }]).catch(reportError);
  };
  const folders = editor.map.folders.map(({ id, name }) => ({ name, onChoose: () => move(id) }));
  return (
    <ActionMenu
      label={LABELS.moveToFolder}
      actions={[...folders, { name: LABELS.ungrouped, onChoose: () => move(null) }]}
    >
      {LABELS.moveToFolder} <Icon name="chevron" />
    </ActionMenu>
  );
}
