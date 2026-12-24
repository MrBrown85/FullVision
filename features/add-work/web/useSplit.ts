import { useState } from 'react';
import { keepSetup, readLastSetup } from '../../../data-api/addWorkKept.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { ScanPage, WorkPage } from '../../../data-api/workPages.ts';
import type { Scan } from '../model/scan.ts';
import { newScan } from '../model/scan.ts';
import type { Matched } from '../model/scanMoves.ts';
import { matchedPieces, movedPage } from '../model/scanMoves.ts';
import { likeLastTime, startedFresh } from '../model/scanSetup.ts';
import { readSplit } from '../model/split.ts';
import { studentsOn } from '../model/where.ts';
import { useStickers } from './useStickers.ts';
import { useTurning } from './useTurning.ts';

/** Each page of the scan, by its place in it. A turned page takes the place of the one before. */
export type Pages = ReadonlyMap<number, WorkPage>;
export type TakePieces = (pieces: readonly (Matched & { readonly pages: readonly WorkPage[] })[]) => void;

function setUp(read: readonly ScanPage[], students: number) {
  const fresh = newScan(
    read.map(({ isBlank }) => isBlank),
    students,
  );
  return { ...likeLastTime(fresh, readLastSetup(), students), fresh };
}

/** A scan that has been read: how it is cut, named and matched. */
export function useSplit(
  read: readonly ScanPage[],
  places: readonly WorkPlace[],
  { takePieces, onClose }: { readonly takePieces: TakePieces; readonly onClose: () => void },
) {
  const students = studentsOn(places);
  const [start] = useState(() => setUp(read, students.length));
  const [scan, setScan] = useState(start.scan);
  const [pages, setPages] = useState<Pages>(() => new Map(read.map(({ page }, at) => [at + 1, page])));
  const [said, say] = useState('');
  /** What was set like last time, until Start Fresh. */
  const [setup, setSetup] = useState(start.said);
  const turning = useTurning(pages, setPages, say);
  const stickers = useStickers(places, scan, pages, !turning.isTurningEvery);
  const ask = { scan, students, stickers };
  const change = (next: Scan, words = '') => {
    setScan(next);
    say(words);
  };
  return {
    scan,
    pages,
    students,
    page: readSplit(ask),
    /** One class's pile can be in the class list's order. */
    mayBeInOrder: places.length < 2,
    said,
    say,
    setup,
    turning,
    change,
    startFresh: () => {
      const next = startedFresh(scan, start.fresh);
      change(next.scan, next.said);
      setSetup('');
    },
    movePage: (no: number, toPiece: number) => {
      const next = movedPage(ask, no, toPiece);
      change(next.scan, next.said);
    },
    match: () => {
      const { matched, left, ...next } = matchedPieces(ask);
      const [place] = places;
      if (place) keepSetup(place, scan);
      takePieces(matched.map(piece => ({ ...piece, pages: piece.nos.flatMap(no => pages.get(no) ?? []) })));
      change(next.scan, next.said);
      if (!left) onClose();
    },
  };
}

export type Split = ReturnType<typeof useSplit>;
