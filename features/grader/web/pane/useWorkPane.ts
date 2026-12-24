import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import type { PageId } from '../../../../data-api/ids.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import { fitNow, zoomChosen, zoomStep } from '../../model/view.ts';
import type { Point } from './hold.ts';
import { pageInView } from './hold.ts';
import { useFitBar } from './useFitBar.ts';
import type { Look } from './useLook.ts';
import { useWheelZoom } from './usePan.ts';
import { usePane } from './usePane.ts';

/** Round the tool bar, and round the pages. */
const EDGE = 24;

export interface PaneRoom {
  /** How wide the pane is, and how much of its right the rubric is over. */
  readonly width: number;
  readonly covered: number;
}

/** A page opened from Side by Side is put at the top once it is wide. */
function useOpening(pane: RefObject<HTMLElement | null>, isWide: boolean, barHeight: number) {
  const wanted = useRef<PageId>(null);
  useLayoutEffect(() => {
    if (!wanted.current || !isWide) return;
    const sheet = pane.current?.querySelector(`[data-page="${CSS.escape(wanted.current)}"]`)?.parentElement;
    wanted.current = null;
    if (!sheet || !pane.current) return;
    const top = sheet.getBoundingClientRect().top - pane.current.getBoundingClientRect().top;
    pane.current.scrollBy(0, top - barHeight - EDGE);
  });
  return (id: PageId) => {
    wanted.current = id;
  };
}

/** The pane, its size, and what its tool bar, the wheel and a press on a page do to it. */
export function useWorkPane(work: GraderWorkSide, look: Look, { width, covered }: PaneRoom) {
  const pane = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const count = work.pages.length + work.writings.length;
  const fit = fitNow(look.view.fit, count);
  const barRoom = width - covered - EDGE;
  const tall = useFitBar(bar, count ? barRoom : 0);
  const barHeight = count ? tall : 0;
  const { zoom } = look.view;
  const { hold, room, spare } = usePane(pane, { zoom, barHeight, covered: fit === 'width' ? 0 : covered });
  const step = (way: -1 | 1, at: Point | null = null) => {
    const next = zoomStep(zoom, way);
    if (!next) return;
    hold.begin(pane.current, true, at);
    look.change({ zoom: next });
  };
  useWheelZoom(pane, step);
  const opens = useOpening(pane, fit === 'width', barHeight);
  return {
    refs: { pane, bar },
    count,
    barRoom,
    fit,
    zoom,
    room,
    styles: {
      '--covered': `${covered}px`,
      '--in-view': `${width - covered}px`,
      '--bar': `${barHeight}px`,
      '--across': `${spare.width}px`,
      '--down': `${spare.height}px`,
    },
    step,
    choose: (choice: string) => {
      hold.begin(pane.current, true);
      look.change(zoomChosen(choice, count));
    },
    open: (id: PageId) => {
      opens(id);
      look.openWide();
    },
    /** This page, or with none named, the one in view. */
    rotate: (id?: PageId) => {
      const turning = id ?? (pane.current && pageInView(pane.current, work.pages));
      if (!turning) return;
      hold.begin(pane.current, true);
      look.turn(turning);
    },
  };
}

export type WorkPane = ReturnType<typeof useWorkPane>;
