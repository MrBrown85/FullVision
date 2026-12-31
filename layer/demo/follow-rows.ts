// What a student was given goes with it when their work is given a rubric (database/functions/mark-return.sql).
import type { Json, ThingEdit } from '../change.ts';
import type { DemoMark, Landed } from './mark.ts';
import type { DemoThings } from './things.ts';

interface Done {
  readonly things: readonly ThingEdit[];
  readonly landed: Landed;
  readonly rows: DemoThings['rows'];
  readonly marks: ReadonlyMap<string, { readonly work: string; readonly mark: DemoMark }>;
}

const idsIn = (all: Json): readonly string[] => (Array.isArray(all) ? all.map(String) : []);

/** Remembers which work each change gave another rubric, for its Undo. */
export function followingRows(): (done: Done) => void {
  const setBy = new Map<string, { readonly works: readonly string[]; readonly chain: readonly string[] }>();
  return ({ things, landed, rows, marks }) => {
    const own = things.filter(({ thing, part }) => thing === 'assessment' && part === 'rubric').map(({ id }) => id);
    const undone = setBy.get(landed.undoes ?? '');
    const works = own.length ? own : (undone?.works ?? []);
    if (!works.length) return;
    const chain = [landed.id, ...(undone?.chain ?? [])];
    setBy.set(landed.id, { works, chain });
    for (const { work, mark } of [...marks.values()].filter(each => works.includes(each.work))) {
      const rubric = rows('assessment')
        .find(({ id }) => id === work)
        ?.put('rubric');
      const about = rows('criterion').filter(({ put }) => put('rubric') === rubric && put('here') === true);
      mark.followRows(chain, landed, criterion => {
        const row = about.find(({ id, put }) => (put('copyOf') ?? id) === criterion);
        return row ? idsIn(row.put('competencies')) : null;
      });
    }
  };
}
