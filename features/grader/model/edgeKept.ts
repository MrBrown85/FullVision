// The rubric's edge as an app draws it: where it is, how far it goes, and what each press, key and drag of it keeps. The
// web page's own is web/pane/useEdge.ts.
import { keepWorkView, readWorkView } from '../../../data-api/workView.ts';
import type { EdgeAt } from './divider.ts';
import { edgePressed, edgeSaid, edgeStepped, widthAt } from './divider.ts';

export interface EdgeLaid {
  /** The rubric floats over the work. */
  readonly isOver: boolean;
  readonly isSmall: boolean;
  readonly width: number;
  /** How far a drag goes. */
  readonly least: number;
  readonly most: number;
  /** "Large, 604 pixels". */
  readonly words: string;
}

const VIEW = { keepWorkView, readWorkView };

const at = (total: number, door: typeof VIEW): EdgeAt => ({ place: door.readWorkView().place ?? 'beside', total });

/** `total`: how wide the Grader is. */
export function readEdge(total: number, door: typeof VIEW = VIEW): EdgeLaid {
  const [view, edge] = [door.readWorkView(), at(total, door)];
  const { now, least, most, words } = edgeSaid(view, edge);
  return { isOver: edge.place === 'over', isSmall: view.isSmall, width: now, least, most, words };
}

/** Dragged to here. */
export function edgeDropped(total: number, width: number, door: typeof VIEW = VIEW): void {
  const edge = at(total, door);
  door.keepWorkView({ [edge.place]: widthAt(width, edge) });
}

/** A press on the handle: large or small. */
export const edgeSwapped = (total: number, door: typeof VIEW = VIEW): void =>
  door.keepWorkView(edgePressed(door.readWorkView(), at(total, door)));

/** ← widens the rubric and → narrows it. */
export const edgeNudged = (total: number, isWider: boolean, door: typeof VIEW = VIEW): void =>
  door.keepWorkView(edgeStepped(door.readWorkView(), at(total, door), isWider ? 'ArrowLeft' : 'ArrowRight'));

/** Rubric Over the Work, on or off. */
export const overSwapped = (door: typeof VIEW = VIEW): void =>
  door.keepWorkView({ place: door.readWorkView().place === 'over' ? 'beside' : 'over' });
