import { useState } from 'react';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { Pile } from '../model/pile.ts';

/** The pages of each file on the page, by the page's own name for it. */
export type PagesOf = ReadonlyMap<string, readonly WorkPage[]>;

/** None is kept once its file has gone: a class's worth is large. `keep` them as the files are put on the page. */
export function usePages({ files }: Pile) {
  const [pages, setPages] = useState<PagesOf>(new Map());
  const here = new Set(files.map(({ id }) => id));
  const left = [...pages].filter(([id]) => here.has(id));
  if (left.length < pages.size) setPages(new Map(left));
  return { pages, keep: (more: PagesOf) => setPages(was => new Map([...was, ...more])) };
}
