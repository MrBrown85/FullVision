// @ts-check
/* Who hears that the data changed: the new screens' door (data-api/changes.ts). shared/data.ts tells it at the three
   places every change passes: a value saved on this device, a value loaded from the server, and a refresh that asks the
   page to draw again. The sync dot's redraw tells it that the state of the saves moved. The pages in teacher/ and
   teacher-mobile/ don't listen; they are drawn again by _invalidateAndRerender as before. */
/** `onlyStudent`: nothing changed but that student's own marks (bumpGradeData says it the same way). */
export type DataHeard = (what: 'data' | 'saving', onlyStudent?: string) => void;

const heard = new Set<DataHeard>();

/** Calls `fn` at each change until the function it answers with is called. */
export function hearData(fn: DataHeard): () => void {
  heard.add(fn);
  return () => heard.delete(fn);
}

export function tellData(what: 'data' | 'saving', onlyStudent?: string): void {
  for (const fn of heard) fn(what, onlyStudent);
}
