// The rubric's edge beside a student's work: how wide the rubric is, how far it can be dragged, and its two sizes.
import type { RubricPlace, WorkView } from '../../../data-api/workView.ts';
import { LABELS } from './labels.ts';

const NARROWEST = 400;
const SMALL = 464;
/** What the work keeps: beside the rubric, the room its tool bar needs; under it, what still shows. */
const WORK_BESIDE = 540;
const WORK_UNDER = 360;
/** Over the work the rubric stands off the page's edges. */
const OFF_EDGE = 16;
/** The page stands this far in from the window, both sides together. */
const MARGIN = 24;
const KEY_STEP = 16;

type Widths = Pick<WorkView, 'isSmall' | 'beside' | 'over'>;

/** `total`: the Grader's own width. */
export interface EdgeAt {
  readonly place: RubricPlace;
  readonly total: number;
}

const widest = ({ place, total }: EdgeAt): number =>
  place === 'over' ? total - WORK_UNDER - OFF_EDGE : Math.min(total * 0.7, total - WORK_BESIDE);

/** The nearest the edge can go to this width. */
export const widthAt = (width: number, at: EdgeAt): number =>
  Math.round(Math.min(Math.max(width, NARROWEST), Math.max(widest(at), 0)));

const large = (total: number): number => Math.min(Math.max((total + MARGIN) * 0.42, 560), 760);

/** How wide the rubric is: as it was dragged in this place, or large or small. */
export function rubricWidth(kept: Widths, at: EdgeAt): number {
  const dragged = kept[at.place];
  if (dragged) return widthAt(dragged, at);
  return Math.round(Math.min(kept.isSmall ? SMALL : large(at.total), at.total - WORK_BESIDE));
}

/** A press on the handle: large or small. From a width it was dragged to it lets that go, for the size further off. */
export function edgePressed(kept: Widths, at: EdgeAt): Partial<WorkView> {
  const isSmall = kept[at.place] ? rubricWidth(kept, at) > SMALL : !kept.isSmall;
  return { isSmall, [at.place]: null };
}

/** ← widens the rubric and → narrows it. */
export const edgeStepped = (kept: Widths, at: EdgeAt, key: 'ArrowLeft' | 'ArrowRight'): Partial<WorkView> => ({
  [at.place]: widthAt(rubricWidth(kept, at) + (key === 'ArrowLeft' ? KEY_STEP : -KEY_STEP), at),
});

interface EdgeSaid {
  readonly now: number;
  readonly least: number;
  readonly most: number;
  /** "Large, 604 pixels". */
  readonly words: string;
}

/** What a screen reader hears of the handle. */
export function edgeSaid(kept: Widths, at: EdgeAt): EdgeSaid {
  const now = rubricWidth(kept, at);
  const size = kept[at.place] ? LABELS.dragged : kept.isSmall ? LABELS.small : LABELS.large;
  return { now, least: NARROWEST, most: widthAt(Infinity, at), words: `${size}, ${now} pixels` };
}
