// A store that lasts as long as the page: for tests, and for Demo Mode.
import type { ClassId, FileId } from './ids.ts';
import type { Change, ClassRow } from './change.ts';
import type { KeptClass, KeptFile, Landing, Store } from './store.ts';

const NOTHING: KeptClass = { number: null, marks: {}, waiting: [], refused: [] };

/** One send at a time, in the order they ask. */
function inTurn(): Store['asOnlySender'] {
  let turn: Promise<unknown> = Promise.resolve();
  return send => {
    const mine = turn.then(send, send);
    turn = mine.catch(() => undefined);
    return mine;
  };
}

export function memoryStore(device: string): Store {
  const classes = new Map<ClassId, KeptClass>();
  const files = new Map<FileId, KeptFile>();
  let listed: readonly ClassRow[] = [];
  const at = (classId: ClassId): KeptClass => classes.get(classId) ?? NOTHING;
  return {
    device,
    load: async classId => at(classId),
    glance: async classId => at(classId),
    onOtherTab: () => () => undefined,
    async add(change: Change) {
      const kept = at(change.classId);
      const { changes = [], files: old = [] } = change.inPlaceOf ?? {};
      const refused = kept.refused.filter(each => !changes.includes(each.change.id));
      classes.set(change.classId, { ...kept, waiting: [...kept.waiting, change], refused });
      for (const id of old) files.delete(id);
    },
    async land({ classId, number, marks, whole, answered, refused }: Landing) {
      const kept = at(classId);
      classes.set(classId, {
        number,
        marks: whole ? marks : { ...kept.marks, ...marks },
        waiting: kept.waiting.filter(change => !answered.includes(change.id)),
        refused: [...kept.refused, ...refused],
      });
    },
    async dropRefused(classId, ids) {
      const kept = at(classId);
      classes.set(classId, { ...kept, refused: kept.refused.filter(({ change }) => !ids.includes(change.id)) });
    },
    countRefused: async () => [...classes.values()].reduce((sum, { refused }) => sum + refused.length, 0),
    classes: async () => listed,
    async keepClasses(rows) {
      listed = rows;
    },
    classesWaiting: async () => [...classes].filter(([, kept]) => kept.waiting.length).map(([id]) => id),
    classesHeld: async () => [...classes].filter(([, kept]) => kept.number !== null).map(([id]) => id),
    async keepFiles(more) {
      for (const file of more) files.set(file.id, file);
    },
    files: async () => [...files.values()],
    file: async id => files.get(id) ?? null,
    dropFile: async id => void files.delete(id),
    asOnlySender: inTurn(),
  };
}
