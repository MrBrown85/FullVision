import type { ClassCompetency, ClassMap, MapFolder } from '../../../data-api/classMap.ts';
import { readClassMap } from '../../../data-api/classMap.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { MapChange } from '../../../data-api/mapChanges.ts';
import { saveMap } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { askDropFolder, askMap, askRemove } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import type { TabProps } from './TabProps.ts';

export interface MapEditor {
  readonly map: ClassMap;
  /** Saves at once: for what can't move a grade. */
  readonly save: (changes: readonly MapChange[]) => void;
  /** Asks first when a grade would move. With a question, always asks it. True once it is saved. */
  readonly change: (
    changes: readonly MapChange[],
    title?: string,
    question?: SettingsQuestion | null,
  ) => Promise<boolean>;
  /** Always asks when the folder holds any. */
  readonly dropFolder: (folder: MapFolder) => Promise<boolean>;
  readonly remove: (going: readonly ClassCompetency[]) => Promise<boolean>;
}

/** The class's competencies, and changing them. */
export function useMap({ of, ask }: Pick<TabProps, 'of' | 'ask'>): MapEditor {
  const map = useDoor(() => readClassMap(of.id));
  const change: MapEditor['change'] = async (changes, title = LABELS.changeOverall, question) => {
    if (!changes.length) return false;
    const asked = question ?? askMap(of.id, readClassState(of.id), changes, title, LABELS.change);
    if (asked && !(await ask({ ...asked, message: asked.words.join('\n') }))) return false;
    return saveMap(of.id, changes);
  };
  const state = () => readClassState(of.id);
  const dropFolder = (folder: MapFolder) =>
    change([{ kind: 'drop folder', id: folder.id }], undefined, askDropFolder(of.id, state(), map, folder));
  const remove = (going: readonly ClassCompetency[]) =>
    change([{ kind: 'remove', ids: going.map(({ id }) => id) }], undefined, askRemove(of.id, state(), going));
  return { map, dropFolder, remove, save: changes => void saveMap(of.id, changes), change };
}
