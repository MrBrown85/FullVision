// @ts-check
/* gone-classes.ts — The classes this sign-in knows are gone, by its connection: deleted here, or dropped from the server's
   class list. It imports nothing: files that load before data-server-calls.ts note a class here, and importing that one
   from them would change the order the data layer loads in, which stops the phone's and the Mac's engine from starting. */
const goneClasses = new WeakMap<FvSupabase, Set<string>>();

export function noteClassGone(cid: string) {
  const sb = getSupabase();
  if (sb) goneClasses.set(sb, new Set(goneClasses.get(sb)).add(cid));
}

export const isClassGone = (sb: FvSupabase, cid: string): boolean => goneClasses.get(sb)?.has(cid) ?? false;
