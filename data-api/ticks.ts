// A folder of competencies with a box of its own, wherever competencies are ticked.
import type { CompetencyId } from './ids.ts';

interface Folder {
  readonly competencies: readonly { readonly id: CompetencyId }[];
}

/** A folder's box: ticked when all its competencies are, a dash for some. */
export function folderTick(folder: Folder, ticked: readonly CompetencyId[]): 'all' | 'some' | 'none' {
  const on = folder.competencies.filter(({ id }) => ticked.includes(id)).length;
  if (!on) return 'none';
  return on === folder.competencies.length ? 'all' : 'some';
}

/** A click on a folder's box ticks everything in it, or clears it when everything was. */
export function toggleFolder(folder: Folder, ticked: readonly CompetencyId[]): readonly CompetencyId[] {
  const inside = folder.competencies.map(({ id }) => id);
  const others = ticked.filter(id => !inside.includes(id));
  return folderTick(folder, ticked) === 'all' ? others : [...others, ...inside];
}
