// The work's side as an app lays it out: the size of every page for the room there is, what its tool bar offers, and what
// a press on it keeps. The web page's own is web/pane/useLook.ts and useWorkPane.ts.
import type { PageId } from '../../../data-api/ids.ts';
import type { WorkFit } from '../../../data-api/workView.ts';
import { keepWorkView, readWorkView } from '../../../data-api/workView.ts';
import { LABELS } from './labels.ts';
import { CARD_COLUMN } from './pins.ts';
import type { PageSize, Room } from './view.ts';
import {
  FIT_NAMES,
  fitNow,
  fitsFor,
  gridOf,
  LETTER,
  PAGE_GAP,
  pageSize,
  roomToMove,
  turned,
  zoomChoices,
  zoomChosen,
  zoomNow,
  zoomOn,
  zoomStep,
} from './view.ts';

/** A page opened from Side by Side, until another fit is chosen. It is not kept. */
export interface OpenedLook {
  readonly fit: WorkFit;
  readonly zoom: number;
}

interface LaidPage {
  readonly page: PageId;
  /** Its picture's width over its height. */
  readonly shape: number;
  /** In degrees. */
  readonly turn: number;
}

export interface WorkToLay {
  readonly pane: Room;
  /** How much of the pane's top its tool bar is over, and of its right the rubric. */
  readonly barHeight: number;
  readonly covered: number;
  readonly pages: readonly LaidPage[];
  readonly writings: number;
  readonly opened: OpenedLook | null;
}

interface FitButton {
  readonly fit: WorkFit;
  readonly name: string;
  readonly isOn: boolean;
}

interface ZoomChoice {
  readonly id: string;
  readonly name: string;
  readonly isOn: boolean;
}

export interface WorkLaid {
  readonly fit: WorkFit;
  readonly zoom: number;
  readonly fits: readonly FitButton[];
  readonly choices: readonly ZoomChoice[];
  readonly canZoomIn: boolean;
  readonly canZoomOut: boolean;
  /** "Zoom: 100%". */
  readonly spoken: string;
  readonly pages: readonly PageSize[];
  /** A sheet of writing, and one with its comments beside it. */
  readonly writing: Room;
  readonly narrower: Room;
  /** Where the comments go. hidden: in Side by Side. */
  readonly cards: 'beside' | 'under' | 'hidden';
  readonly cardColumn: number;
  readonly gap: number;
  /** Round the pages. */
  readonly edge: number;
  /** How many go in a row in Side by Side. 1 in the others. */
  readonly across: number;
  /** How far past each side the work can be moved. */
  readonly spare: Room;
  /** The rubric's part of the pane is left clear: at Fit Width the page goes under it. */
  readonly covered: number;
}

const EDGE = 24;
const VIEW = { keepWorkView, readWorkView };

function lookNow(opened: OpenedLook | null, count: number, door: typeof VIEW) {
  const kept = opened ?? door.readWorkView();
  return { fit: fitNow(kept.fit, count), zoom: zoomNow(kept.zoom) };
}

export function layWork(at: WorkToLay, door: typeof VIEW = VIEW): WorkLaid {
  const { pane, barHeight, pages, writings, opened } = at;
  const count = pages.length + writings;
  const look = lookNow(opened, count, door);
  const { fit, zoom } = look;
  const covered = fit === 'width' ? 0 : at.covered;
  const room = {
    width: Math.max(80, pane.width - 2 * EDGE - covered),
    height: Math.max(80, pane.height - barHeight - 2 * EDGE),
  };
  const sheet = (width: number) => pageSize(look, { ...room, width }, LETTER, 0, count).sheet;
  return {
    ...look,
    fits: fitsFor(count).map(each => ({ fit: each, name: FIT_NAMES[each], isOn: each === fit })),
    choices: zoomChoices(zoom, count).map(each => ({ ...each, isOn: each.id === zoomOn(fit, zoom) })),
    canZoomIn: zoomStep(zoom, 1) !== null,
    canZoomOut: zoomStep(zoom, -1) !== null,
    spoken: `${LABELS.zoom}: ${zoom}%`,
    pages: pages.map(({ shape, turn }) => pageSize(look, room, shape, turn, count)),
    writing: sheet(room.width),
    narrower: sheet(room.width - CARD_COLUMN),
    cards: fit === 'all' ? 'hidden' : room.width < 2 * CARD_COLUMN ? 'under' : 'beside',
    cardColumn: CARD_COLUMN,
    gap: PAGE_GAP,
    edge: EDGE,
    across: fit === 'all' ? gridOf(count).across : 1,
    spare: roomToMove(zoom, pane),
    covered,
  };
}

/** Keeps what changed for the next work opened on this device, and answers what is still only for now. */
function changed(to: Partial<OpenedLook>, opened: OpenedLook | null, door: typeof VIEW): OpenedLook | null {
  door.keepWorkView(to);
  return to.fit || !opened ? null : { ...opened, zoom: to.zoom ?? opened.zoom };
}

/** A fit or a percent, from the bar or the zoom's menu. */
export const zoomPicked = (
  choice: string,
  count: number,
  opened: OpenedLook | null,
  door: typeof VIEW = VIEW,
): OpenedLook | null => changed(zoomChosen(choice, count), opened, door);

/** + (`isIn`) or −. */
export function zoomStepped(isIn: boolean, opened: OpenedLook | null, door: typeof VIEW = VIEW): OpenedLook | null {
  const zoom = zoomStep(zoomNow((opened ?? door.readWorkView()).zoom), isIn ? 1 : -1);
  return zoom ? changed({ zoom }, opened, door) : opened;
}

/** A quarter turn on. */
export const turnedOn = (turn: number): number => turned(turn);
