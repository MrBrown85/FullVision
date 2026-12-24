// Pictures the Mac app makes for Add Work: a file's pages, a scan's, a page turned, and the codes on one. The web does these in
// the browser. Here each is asked for, and the app takes them one at a time.
import type { MadeWorkPage, WhyUnread } from '../../../data-api/madePages.ts';
import { letPagesGo, pageFrom } from '../../../data-api/madePages.ts';
import type { CodeSeen } from '../../../data-api/stickerSeen.ts';

/** In the order they are done when several wait. */
const JOBS = ['turn', 'scan', 'file', 'codes', 'end'] as const;
type PageJobDoes = (typeof JOBS)[number];

export interface PageJob {
  readonly id: string;
  /** end: Add Work has closed. */
  readonly does: PageJobDoes;
  /** The app's own name for the file, or the address of the page's picture. */
  readonly of: string;
  /** Half way round, for a page. A quarter turn clockwise otherwise. */
  readonly isHalf: boolean;
}

/** What came of one. */
export interface PageJobDone {
  /** None when it couldn't be done. */
  readonly pages: readonly MadeWorkPage[];
  /** For a scan: how much each page's picture changes, which says whether it is blank. */
  readonly changes: readonly number[];
  readonly why: WhyUnread | null;
  readonly codes: readonly CodeSeen[];
}

interface Asked {
  readonly job: PageJob;
  readonly done: (made: PageJobDone) => void;
}

const END: PageJob = { id: '', does: 'end', of: '', isHalf: false };
const waiting: Asked[] = [];
const taken = new Map<string, Asked>();
let wake: (() => void) | null = null;
let count = 0;
let isOpen = false;

export function jobsOpened(): void {
  isOpen = true;
}

const NOTHING: PageJobDone = { pages: [], changes: [], why: null, codes: [] };

/** Nothing more is made. Whoever waits for a picture is answered with none: left waiting, they would hold up all that the
 * next Add Work asks for. */
export function jobsClosed(): void {
  isOpen = false;
  const left = [...waiting, ...taken.values()];
  waiting.length = 0;
  taken.clear();
  for (const { done } of left) done(NOTHING);
  wake?.();
}

export async function made(does: PageJobDoes, of: string, isHalf = false): Promise<PageJobDone> {
  count += 1;
  const job = { id: `page-job-${count}`, does, of, isHalf };
  return new Promise(done => {
    waiting.push({ job, done });
    wake?.();
  });
}

/** The next to do, once there is one. */
export async function nextPageJob(): Promise<PageJob> {
  while (isOpen && !waiting.length)
    await new Promise<void>(ready => {
      wake = ready;
    });
  wake = null;
  const [first] = [...waiting].sort((a, b) => JOBS.indexOf(a.job.does) - JOBS.indexOf(b.job.does));
  if (!isOpen || !first) return END;
  waiting.splice(waiting.indexOf(first), 1);
  taken.set(first.job.id, first);
  return first.job;
}

export function pageJobDone(id: string, done: PageJobDone): void {
  const asked = taken.get(id);
  taken.delete(id);
  if (asked) asked.done(done);
  // Made for an Add Work that has closed since.
  else letPagesGo(done.pages.map(pageFrom));
}

/** Jobs of a kind not begun yet are no longer wanted. */
export function jobsDropped(does: PageJobDoes): void {
  const [left, dropped] = [true, false].map(isLeft => waiting.filter(({ job }) => (job.does !== does) === isLeft));
  waiting.splice(0, waiting.length, ...(left ?? []));
  for (const { done } of dropped ?? []) done(NOTHING);
}
