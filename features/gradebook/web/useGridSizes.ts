import type { RefObject } from 'react';
import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { LONG_READINGS } from '../../../data-api/benchmark.ts';
import { readNamesWidth, readTitlesHeight, setNamesWidth, setTitlesHeight } from '../../../data-api/gradebook.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readOverall } from '../../../data-api/overall.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { NEEDS_CATEGORY, titleLine } from '../model/columnTitle.ts';
import { fittedNames, fittedTitles, namesWithin, readingWidth, rowHeight, titlesWithin } from '../model/gridSize.ts';
import { textWidth, useFontsIn } from './textWidth.ts';

const short = matchMedia('(max-height: 700px)');
const watchShort = (tell: () => void) => {
  short.addEventListener('change', tell);
  return () => short.removeEventListener('change', tell);
};

/** A size the teacher can drag: the one being dragged to, the one they kept, or the fitted one. */
export interface Edge {
  readonly size: number;
  /** While it is dragged. */
  readonly onMove: (size: number) => void;
  /** Kept with their account. */
  readonly onKeep: (size: number) => void;
  readonly onFit: () => void;
}

function useEdge(
  kept: number | null,
  fitted: number,
  within: (size: number) => number,
  keep: (size: number | null) => void,
): Edge {
  const [dragged, setDragged] = useState<number | null>(null);
  const put = (size: number | null) => {
    setDragged(null);
    keep(size);
  };
  return {
    size: dragged ?? (kept ? within(kept) : fitted),
    onMove: size => setDragged(within(size)),
    onKeep: size => put(within(size)),
    onFit: () => put(null),
  };
}

const TAG = { sides: 8, gap: 4 };
/** Round a name: its row's sides, the gap before the grade, and the line beside the names. */
const ROUND_NAME = 24 + 8 + 2;

/** The room a student's name, tags and grade need. */
function rowWidth(classId: ClassId, student: Student, isTall: boolean): number {
  const { grades, word } = readOverall(classId, student.id);
  const tags = student.designations.map(({ code }) => textWidth(code, 700, 12, '--font-mono') + TAG.sides + TAG.gap);
  const lines = [...grades.map(({ text }) => textWidth(text, 700, isTall ? 13 : 12)), textWidth(word || '—', 600, 12)];
  const name = textWidth(student.name, 500, 14);
  return tags.reduce((sum, tag) => sum + tag, name) + Math.max(...lines) + ROUND_NAME;
}

const useShort = (): boolean => useSyncExternalStore(watchShort, () => short.matches);

export const useRowHeight = (isTall: boolean): number => rowHeight(isTall, useShort());

function useWidth(element: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const box = element.current;
    if (!box) return undefined;
    const look = () => setWidth(box.clientWidth);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box);
    return () => watch.disconnect();
  }, [element]);
  return width;
}

/** The names' width, as the teacher keeps it or as the class needs, in either view. */
export function useNamesEdge(
  grid: RefObject<HTMLElement | null>,
  classId: ClassId,
  students: readonly Student[],
  isTall: boolean,
): Edge {
  const width = useWidth(grid);
  // Asked for its answer: the names are measured again once their fonts are in.
  useFontsIn();
  const longest = useDoor(() => Math.max(0, ...students.map(student => rowWidth(classId, student, isTall))));
  return useEdge(useDoor(readNamesWidth), fittedNames(longest, width, isTall), namesWithin, setNamesWidth);
}

/** The names' width and the titles' height in Scores, as the teacher keeps them or as the class needs. */
export function useGridSizes(
  grid: RefObject<HTMLElement | null>,
  classId: ClassId,
  students: readonly Student[],
  assessments: readonly Assessment[],
) {
  const isShort = useShort();
  const fontsIn = useFontsIn();
  const names = useNamesEdge(grid, classId, students, false);
  const longestTitle = useMemo(() => {
    const lines = assessments.flatMap(piece => [
      // With the arrow after it, which would otherwise take its last letters' room.
      textWidth(`${piece.title} ▾`, 600, 12),
      textWidth(titleLine(piece) + (piece.needsCategory ? ` · ${NEEDS_CATEGORY}` : ''), 400, 12),
    ]);
    return fontsIn || lines.length ? Math.max(0, ...lines) : 0;
  }, [assessments, fontsIn]);
  const titles = useEdge(useDoor(readTitlesHeight), fittedTitles(longestTitle, isShort), titlesWithin, setTitlesHeight);
  // A reading benchmark's long words, as its cells draw them. Asked, so they are measured again once the fonts are in:
  // worked out in the drawing, React's compiler would keep the first answer.
  const reading = useDoor(() => readingWidth(Math.max(...LONG_READINGS.map(word => textWidth(word, 600, 13)))));
  return { names, titles, reading };
}
