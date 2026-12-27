// A store that lasts as long as the page: for tests, and for Demo Mode.
import type { ClassId } from './ids.ts';
import type { Change, ClassRow } from './change.ts';
import type { KeptClass, Landing, Store } from './store.ts';

const NOTHING: KeptClass = { number: null, marks: {}, waiting: [] };

export function memoryStore(device: string): Store {
  const classes = new Map<ClassId, KeptClass>();
  let listed: readonly ClassRow[] = [];
  let turn: Promise<unknown> = Promise.resolve();
  const at = (classId: ClassId): KeptClass => classes.get(classId) ?? NOTHING;
  return {
    device,
    load: async classId => at(classId),
    glance: async classId => at(classId),
    onOtherTab: () => () => undefined,
    async add(change: Change) {
      const kept = at(change.classId);
      classes.set(change.classId, { ...kept, waiting: [...kept.waiting, change] });
    },
    async land({ classId, number, marks, whole, answered }: Landing) {
      const kept = at(classId);
      classes.set(classId, {
        number,
        marks: whole ? marks : { ...kept.marks, ...marks },
        waiting: kept.waiting.filter(change => !answered.includes(change.id)),
      });
    },
    classes: async () => listed,
    async keepClasses(rows) {
      listed = rows;
    },
    classesWaiting: async () => [...classes].filter(([, kept]) => kept.waiting.length).map(([id]) => id),
    asOnlySender(send) {
      const mine = turn.then(send, send);
      turn = mine.catch(() => undefined);
      return mine;
    },
  };
}
