// Making a class: New Class's and Duplicate Class's. It is one change, so a class is never made without what fills it.
import type { Fields } from '../layer/fields.ts';
import type { Making } from '../layer/things.ts';
import type { ClassId } from './ids.ts';
import { toCategoryId, toClassId } from './ids.ts';
import type { MapRows } from './mapRows.ts';
import { makingsOf } from './mapRows.ts';
import { isDemo } from './open.ts';
import { layer } from './parts.ts';
import { isOffline, keepUnsaved } from './saving.ts';
import { sendNow } from './sending.ts';

/** 'competencies not saved': the class is made. The others: none is. */
export type NewClassProblem =
  'needs connection' | 'not allowed' | 'not loaded' | 'blank name' | 'terms' | 'not made' | 'competencies not saved';

/** How it went. With a `classId` the class exists: open it whatever `why` says, and `finishClass` sends what is owed. */
export interface NewClassAnswer {
  readonly classId: ClassId | null;
  /** Null: all of it is saved, or is on its way as the sync dot says. */
  readonly why: NewClassProblem | null;
}

export const refusedClass = (why: NewClassProblem): NewClassAnswer => ({ classId: null, why });

/** A class not sent yet is easily lost, so none is made without a connection. Demo Mode has no server to reach. */
export const needsConnection = (): boolean => !isDemo() && isOffline();

type Category = Omit<Fields<'category'>, 'position'>;

interface NewRows {
  readonly own: Partial<Fields<'class'>>;
  readonly categories: readonly Category[];
  readonly map: MapRows;
}

/** One still on its way when the server is slow is the sync dot's to tell of. */
async function make({ own, categories, map }: NewRows): Promise<NewClassAnswer> {
  const id = toClassId(crypto.randomUUID());
  const { changes, things } = layer();
  const rows: readonly Making<'category'>[] = categories.map((fields, position) => ({
    thing: 'category',
    id: toCategoryId(crypto.randomUUID()),
    fields: { ...fields, position },
  }));
  keepUnsaved(`new-class|${id}`, true);
  try {
    await changes.open(id);
    things.make(id, [{ thing: 'class', id, fields: own }, ...rows, ...makingsOf(map)]);
    await sendNow(id).catch(() => undefined);
    // Refused, it is gone from here as well.
    return things.read(id, 'class', id) ? { classId: id, why: null } : refusedClass('not made');
  } finally {
    keepUnsaved(`new-class|${id}`, false);
  }
}

const making = new Map<string, Promise<NewClassAnswer>>();

/** Asked for again while it is on its way, it is the same class. */
export function makeOnce(asked: string, rows: () => NewRows): Promise<NewClassAnswer> {
  const isUnderWay = making.get(asked);
  if (isUnderWay) return isUnderWay;
  const made = make(rows()).finally(() => making.delete(asked));
  making.set(asked, made);
  return made;
}
