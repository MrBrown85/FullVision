import type { ClassCompetency, ClassMap, MapFolder } from '../../../data-api/classMap.ts';
import { readClassMap } from '../../../data-api/classMap.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { SubjectId } from '../../../data-api/ids.ts';
import type { MapChange } from '../../../data-api/mapChanges.ts';
import { askForRemoved, saveMap } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { askDropFolder, askMap, askRemove } from '../model/competencies.ts';
import { askDeleteSubject } from '../model/deleting.ts';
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
  /** Always asks when any competency is under it. One that never held anything goes at once. */
  readonly dropSubject: (subject: SubjectId) => Promise<void>;
  readonly remove: (going: readonly ClassCompetency[]) => Promise<boolean>;
}

/** The class's competencies, and changing them. */
export function useMap({ of, ask, say }: Pick<TabProps, 'of' | 'ask' | 'say'>): MapEditor {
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
  const dropSubject = async (subject: SubjectId) => {
    // One removed on another device is known only to the server, and its scores would go with the course.
    const isKnown = await askForRemoved(of.id);
    const now = readClassMap(of.id);
    const asked = askDeleteSubject(of.id, state(), now, subject);
    if (asked) {
      const { question } = asked;
      if (await ask({ ...question, message: question.words.join('\n'), isDanger: true }))
        saveMap(of.id, [asked.change]);
    } else if (!isKnown || !saveMap(of.id, [{ kind: 'drop subject', id: subject }])) say(LABELS.cantDeleteSubject);
  };
  return { map, dropFolder, dropSubject, remove, save: changes => void saveMap(of.id, changes), change };
}
