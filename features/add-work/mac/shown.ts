// Everything the Mac's Add Work shows, in one answer.
import type { Layout } from '../../../data-api/addWorkKept.ts';
import { readLayout } from '../../../data-api/addWorkKept.ts';
import type { PageLook } from '../../../data-api/madePages.ts';
import { lookOf } from '../../../data-api/madePages.ts';
import type { AddWorkPage } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import { pileWords, readingWords } from '../model/scanMoves.ts';
import type { SplitPage } from '../model/split.ts';
import { readSplit } from '../model/split.ts';
import { turnWords } from '../model/turning.ts';
import type { Held } from './held.ts';
import { beingReadOf, heldWork, placesOf } from './held.ts';
import type { Cutting, HeldScan } from './scanHeld.ts';
import { askOf } from './scanHeld.ts';
import { LABELS } from '../model/labels.ts';

interface FileLooks {
  readonly fileId: string;
  readonly pages: readonly PageLook[];
}

interface SheetLook extends PageLook {
  readonly no: number;
}

export interface SplitShown {
  readonly page: SplitPage;
  readonly looks: readonly SheetLook[];
  readonly perStudent: number;
  readonly leavesBlanksOut: boolean;
  readonly isInListOrder: boolean;
  /** One class's pile can be in the class list's order. */
  readonly mayBeInOrder: boolean;
  readonly said: string;
  readonly setup: string;
  readonly turnWords: string;
  readonly isAllTurned: boolean;
  /** A page or every page is on its way round. */
  readonly isTurning: boolean;
  readonly isTurningEvery: boolean;
  /** Those going a quarter turn. */
  readonly turning: readonly number[];
}

interface ScanShown {
  /** "56 Pages · Cell Lab · Science 8 · 28 Students" */
  readonly about: string;
  /** "Reading Page 3 of 56…", and how far along that is, from 0 to 1. */
  readonly step: string;
  readonly far: number;
  readonly refusal: string;
  readonly split: SplitShown | null;
  /** What closing it now would lose. '' for nothing. */
  readonly loses: string;
}

export interface AddWorkShown {
  readonly page: AddWorkPage;
  readonly layout: Layout;
  readonly looks: readonly FileLooks[];
  /** What was left out of the files just given. */
  readonly said: string;
  readonly isRunning: boolean;
  /** What the second class's switch says, in place of its usual words. */
  readonly twoSaid: string;
  readonly isTwoReading: boolean;
  readonly scan: ScanShown | null;
}

function splitShown(cut: Cutting, held: Held): SplitShown {
  const { scan, every, turning } = cut;
  return {
    page: readSplit(askOf(cut, placesOf(held))),
    looks: [...cut.pages].map(([no, page]) => ({ no, ...lookOf(page) })),
    perStudent: scan.perStudent,
    leavesBlanksOut: scan.leavesBlanksOut,
    isInListOrder: scan.isInListOrder,
    mayBeInOrder: !held.second,
    said: cut.said,
    setup: cut.setup,
    turnWords: turnWords(every),
    isAllTurned: every.isTurned,
    isTurning: every.step !== null || turning.length > 0,
    isTurningEvery: every.step !== null,
    turning,
  };
}

function scanShown(scan: HeldScan, about: string, held: Held): ScanShown {
  const { step, page, pages, refusal, cut } = scan;
  const split = cut && splitShown(cut, held);
  const count = split?.page.pieces.length ?? 0;
  const words = page ? `Reading Page ${page} of ${pages}…` : LABELS.opening;
  const left = count === 1 ? '1 piece is waiting.' : `${count} pieces are waiting.`;
  const all = cut?.scan.sheets.length ?? pages;
  return {
    about: [all && pileWords(all), about].filter(Boolean).join(' · '),
    step: step === 'blank' ? LABELS.lookingForBlanks : words,
    far: step === 'blank' || !pages ? Number(step === 'blank') : page / pages,
    refusal,
    split,
    loses: refusal ? '' : split ? left : readingWords(page),
  };
}

/** Null when Add Work isn't open. */
export function readAddWorkShown(): AddWorkShown | null {
  const held = heldWork();
  if (!held) return null;
  const page = readAddWork(placesOf(held), held.adding, beingReadOf(held));
  return {
    page,
    layout: readLayout(),
    looks: [...held.pages].map(([fileId, pages]) => ({ fileId, pages: pages.map(lookOf) })),
    said: held.said,
    isRunning: held.isRunning,
    twoSaid: held.wanted ? `Reading ${held.wanted.className}…` : held.twoSaid,
    isTwoReading: held.wanted !== null,
    scan: held.scan && scanShown(held.scan, page.about, held),
  };
}
