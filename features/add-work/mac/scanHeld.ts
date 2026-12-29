// Split the Scan while it is open in the Mac or iPhone app: the scan's pages, how it is cut and named, and what its stickers say.
import { keepSetup, readLastSetup } from '../../../data-api/addWorkKept.ts';
import { letPagesGo, lookOf, pageFrom, unreadWords } from '../../../data-api/madePages.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { BLANK_BELOW, TOO_BIG } from '../../../data-api/scanLimits.ts';
import type { StickerCode, StickerFound } from '../../../data-api/stickers.ts';
import { readStickerCodes } from '../../../data-api/stickers.ts';
import { stickerSeen } from '../../../data-api/stickerSeen.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { ChoiceMade } from '../model/choices.ts';
import type { Stickers } from '../model/pieces.ts';
import { NO_STICKERS } from '../model/pieces.ts';
import type { Scan } from '../model/scan.ts';
import { newScan, runsOf } from '../model/scan.ts';
import { likeLastTime } from '../model/scanSetup.ts';
import type { SplitAsk } from '../model/split.ts';
import type { EveryPage } from '../model/turning.ts';
import { NOT_TURNED, NOT_TURNED_WORDS, turnAll, withPage } from '../model/turning.ts';
import { studentsOn } from '../model/where.ts';
import { made } from './jobs.ts';

/** A page's sticker, and the picture it was read from: a turned page is read again. */
interface Seen {
  readonly page: WorkPage;
  readonly found: StickerFound | null;
}

export interface Cutting {
  readonly fresh: Scan;
  readonly scan: Scan;
  readonly pages: ReadonlyMap<number, WorkPage>;
  readonly said: string;
  /** What was set like last time, until Start Fresh. */
  readonly setup: string;
  readonly codes: readonly StickerCode[];
  readonly seen: ReadonlyMap<number, Seen>;
  /** The pages being turned a quarter turn. */
  readonly turning: readonly number[];
  readonly every: EveryPage<WorkPage>;
  /** The iPhone's: what to do for a student whose piece is still on the scan and who has work in. */
  readonly picks: readonly ChoiceMade[];
  /** The iPhone's: the words read at the top of a page, by its picture. */
  readonly words: ReadonlyMap<string, readonly string[]>;
}

export interface HeldScan {
  /** The start of its pieces' names as files: no two scans share one. */
  readonly name: string;
  readonly step: 'read' | 'blank';
  readonly page: number;
  readonly pages: number;
  /** Why it can't be used. '' when it can, or while it is read. */
  readonly refusal: string;
  /** Null until it is read. */
  readonly cut: Cutting | null;
  readonly leave: () => void;
  readonly isLeft: () => boolean;
}

/** Changes the scan, unless it has been closed or another opened. */
export type ChangeScan = (next: (now: HeldScan) => Partial<HeldScan>) => void;

export const changeCut =
  (change: ChangeScan) =>
  (next: (now: Cutting) => Partial<Cutting>): void =>
    change(({ cut }) => (cut ? { cut: { ...cut, ...next(cut) } } : {}));

let count = 0;

export function newHeldScan(): HeldScan {
  let isGone = false;
  count += 1;
  return {
    name: `piece-${count}`,
    step: 'read',
    page: 0,
    pages: 0,
    refusal: '',
    cut: null,
    leave: () => {
      isGone = true;
    },
    isLeft: () => isGone,
  };
}

/** Reads a PDF of the whole pile, and cuts it. */
export async function scanRead(key: string, places: readonly WorkPlace[], own: HeldScan, change: ChangeScan) {
  const { pages: read, changes, why } = await made('scan', key);
  if (own.isLeft()) return letPagesGo(read.map(pageFrom));
  if (why || !read.length)
    return change(() => ({ refusal: why === 'too_long' ? TOO_BIG : unreadWords(why ?? 'unreadable') }));
  const students = studentsOn(places).length;
  const fresh = newScan(
    read.map((_, at) => (changes[at] ?? Infinity) < BLANK_BELOW),
    students,
  );
  const { scan, said } = likeLastTime(fresh, readLastSetup(), students);
  const pages = new Map(read.map((page, at) => [at + 1, pageFrom(page)]));
  const rest = { said: '', codes: [], seen: new Map(), turning: [], every: NOT_TURNED, picks: [], words: new Map() };
  change(() => ({ cut: { fresh, scan, pages, setup: said, ...rest } }));
  const codes = await readStickerCodes(places.map(({ classId }) => classId));
  if (codes.length) changeCut(change)(() => ({ codes }));
}

export function stickersOf({ codes, seen, pages }: Cutting): Stickers {
  if (!codes.length) return NO_STICKERS;
  const found = [...seen].flatMap(([no, each]) => (pages.get(no) === each.page ? [[no, each.found] as const] : []));
  return { codes, found: new Map(found) };
}

export const askOf = (cut: Cutting, places: readonly WorkPlace[]): SplitAsk => ({
  scan: cut.scan,
  students: studentsOn(places),
  stickers: stickersOf(cut),
});

/** The next page to look for a sticker on: piece by piece from the top, so names come steadily. */
export function nextUnseen({ codes, scan, pages, seen, every }: Cutting): readonly [number, WorkPage] | null {
  if (!codes.length || every.step) return null;
  for (const no of runsOf(scan).flatMap(({ kept }) => kept.flatMap(at => scan.sheets[at]?.no ?? []))) {
    const page = pages.get(no);
    if (page && seen.get(no)?.page !== page) return [no, page];
  }
  return null;
}

/** Looks at pages while there are any not looked at. */
export async function stickersLookedFor(own: HeldScan, cutNow: () => Cutting | null, change: ChangeScan) {
  for (let cut = cutNow(); cut && !own.isLeft(); cut = cutNow()) {
    const next = nextUnseen(cut);
    if (!next) return;
    const [no, page] = next;
    const { codes } = await made('codes', lookOf(page).photo);
    if (own.isLeft()) return;
    changeCut(change)(({ seen }) => ({ seen: new Map(seen).set(no, { page, found: stickerSeen(codes) }) }));
  }
}

const turned = (isHalf: boolean) => async (page: WorkPage) => {
  const [next] = (await made('turn', lookOf(page).photo, isHalf)).pages;
  return next ? pageFrom(next) : null;
};

export async function pageTurned(no: number, cut: Cutting, change: ChangeScan): Promise<void> {
  const was = cut.pages.get(no);
  if (!was || cut.turning.includes(no) || cut.every.step) return;
  const set = changeCut(change);
  set(({ turning }) => ({ turning: [...turning, no] }));
  const now = await turned(false)(was);
  set(({ turning, pages }) => ({
    turning: turning.filter(each => each !== no),
    ...(now ? { pages: withPage(no, was, now)(pages) } : { said: NOT_TURNED_WORDS }),
  }));
}

export async function everyTurned(own: HeldScan, cut: Cutting, change: ChangeScan): Promise<void> {
  if (cut.every.step || cut.turning.length) return;
  const set = changeCut(change);
  const all = cut.pages.size;
  const next = await turnAll(cut.pages, cut.every, { turn: turned(true), isLeft: own.isLeft }, (done, turn) =>
    set(({ pages, every }) => (turn ? { pages: turn(pages) } : { every: { ...every, step: { done, all } } })),
  );
  if (next) set(() => ({ every: next }));
}

export const setupKept = (place: WorkPlace, { scan }: Cutting): void => keepSetup(place, scan);
