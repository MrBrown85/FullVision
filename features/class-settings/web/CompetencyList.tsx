import type { DragEvent, ReactNode } from 'react';
import { useRef, useState } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import type { ClassId, CompetencyId, FolderId } from '../../../data-api/ids.ts';
import { addFolder, listParts } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import { CompetencyRow } from './CompetencyRow.tsx';
import { FolderBox } from './FolderBox.tsx';
import type { MapEditor } from './useMap.ts';

/** How long one is held over another, in no folder, before the two make a folder. */
const JOINS_AFTER = 300;

/** What is dragged, and what it is over. `joins`: letting go puts both in a new folder. */
interface Drag {
  readonly id: CompetencyId;
  readonly over: string;
  readonly joins: boolean;
}

interface Props {
  readonly classId: ClassId;
  readonly editor: MapEditor;
  readonly opened: ReadonlySet<string>;
  readonly onOpen: (id: string) => void;
  /** Just made: ready to be named. */
  readonly fresh: string;
  readonly onFresh: (id: string) => void;
  readonly onRemove: (competency: ClassCompetency) => void;
}

/** Every competency among the folders, in the teacher's order. One can be dragged past another, or into a folder. */
export function CompetencyList(props: Props) {
  const { classId, editor, opened, fresh } = props;
  const { map } = editor;
  const drag = useDrag(props);
  const row = (competency: ClassCompetency, folder: FolderId | null) => (
    <CompetencyRow
      key={competency.id}
      {...{ classId, competency, editor }}
      isOpen={opened.has(competency.id)}
      isNew={fresh === competency.id}
      onOpen={() => props.onOpen(competency.id)}
      onRemove={() => props.onRemove(competency)}
      drag={drag.on(competency, folder)}
    />
  );
  const drop = (folder: FolderId | null, words: string) => (
    <div className={css['empty']} {...drag.into(folder, `into-${folder ?? 'none'}`)}>
      {words}
    </div>
  );
  const isAllIn = map.folders.length > 0 && !map.competencies.some(({ folder }) => !folder);
  const parts = listParts(map);
  return (
    <div className={css['list']}>
      {!parts.length && <p>{LABELS.noneYet}</p>}
      {parts.map(({ key, folder, competencies }): ReactNode =>
        folder ? (
          <FolderBox
            key={key}
            {...{ folder, editor }}
            count={competencies.length}
            isNew={fresh === folder.id}
            // Over one inside it is over it still: it stays open.
            isOver={[folder.id, ...competencies.map(({ id }) => id)].some(drag.isOver)}
            drop={drag.into(folder.id, folder.id)}
          >
            {competencies.length ? competencies.map(each => row(each, folder.id)) : drop(folder.id, LABELS.dragHere)}
          </FolderBox>
        ) : (
          <div key={key} className={css['loose']}>
            {competencies.map(each => row(each, null))}
          </div>
        ),
      )}
      {isAllIn && drop(null, `${LABELS.ungrouped}: ${LABELS.allInFolders}`)}
    </div>
  );
}

/** What is dragged, and what it is held over. */
function useHeld() {
  const [drag, setDrag] = useState<Drag | null>(null);
  const held = useRef<ReturnType<typeof setTimeout>>(undefined);
  const end = () => {
    clearTimeout(held.current);
    setDrag(null);
  };
  const over = (event: DragEvent, key: string, joinable: boolean) => {
    if (!drag || drag.id === key) return;
    event.preventDefault();
    event.stopPropagation();
    if (drag.over === key) return;
    clearTimeout(held.current);
    setDrag({ ...drag, over: key, joins: false });
    if (joinable) held.current = setTimeout(() => setDrag({ ...drag, over: key, joins: true }), JOINS_AFTER);
  };
  return { drag, over, end, start: (id: CompetencyId) => setDrag({ id, over: '', joins: false }) };
}

function useDrag({ editor, onFresh }: Props) {
  const { drag, over, end, start } = useHeld();
  const place = (folder: FolderId | null, before: CompetencyId | null) => {
    if (drag) editor.change([{ kind: 'place', ids: [drag.id], folder, before }]).catch(reportError);
    end();
  };
  const join = async (ids: readonly CompetencyId[]) => {
    const change = addFolder(editor.map, ids);
    end();
    if (await editor.change([change])) onFresh(change.id);
  };
  return {
    isOver: (key: string) => drag?.over === key,
    /** For a competency: dropping on it puts the dragged one before it. */
    on: ({ id }: ClassCompetency, folder: FolderId | null) => ({
      isOver: drag?.over === id,
      joins: drag?.over === id && drag.joins,
      onStart: () => start(id),
      onEnd: end,
      onOver: (event: DragEvent) => over(event, id, folder === null),
      onDrop: (event: DragEvent) => {
        if (!drag || drag.id === id) return;
        event.preventDefault();
        event.stopPropagation();
        if (drag.joins) join([drag.id, id]).catch(reportError);
        else place(folder, id);
      },
    }),
    /** For a folder, or the place for those in none: at its end. */
    into: (folder: FolderId | null, key: string) => ({
      'data-over': drag?.over === key || undefined,
      onDragOver: (event: DragEvent) => over(event, key, false),
      onDrop: (event: DragEvent) => {
        if (!drag) return;
        event.preventDefault();
        event.stopPropagation();
        place(folder, null);
      },
    }),
  };
}
