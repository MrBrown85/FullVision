// What a press, a drag or a line of a menu does on the Mac's calendar.
import { hideModule } from '../../../data-api/calendarKeep.ts';
import { duplicateWork } from '../../../data-api/classCopies.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { dayOf, dayWords, isoOf } from '../../../data-api/dayNumbers.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { readLateWork } from '../../../data-api/lateWork.ts';
import { markNoSchool, markSchool, readNoSchool, readNoSchoolElsewhere } from '../../../data-api/noSchool.ts';
import type { TalkAnswer } from '../../../data-api/talk.ts';
import { startTalk, talkPart } from '../../../data-api/talk.ts';
import type { WorkAsked } from '../model/asked.ts';
import { isClosed, menuDays, readMonth } from '../model/calendar.ts';
import type { CalendarDone } from '../model/calendarAct.ts';
import {
  askMove,
  lateChosen,
  moduleChosen,
  noDueToggled,
  pieceHidden,
  pieceMoved,
  piecesShown,
} from '../model/calendarAct.ts';
import type { CalendarPiece } from '../model/calendarLayout.ts';
import type { MoveKind } from '../model/calendarMoves.ts';
import { LABELS } from '../model/labels.ts';
import { dayOrNone } from './calendar.ts';

interface CalendarQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

export interface CalendarAnswer {
  readonly question: CalendarQuestion | null;
  /** For the line beside the month and its Undo. */
  readonly done: CalendarDone | null;
}

const NOTHING: CalendarAnswer = { question: null, done: null };
const did = (done: CalendarDone | null): CalendarAnswer => ({ question: null, done });

/** Every piece is here whatever the month, so any one will do. */
const pieceOf = (classId: ClassId, asked: WorkAsked, id: AssessmentId): CalendarPiece | undefined =>
  readMonth(classId, readToday(classId).slice(0, 7), asked).pieces.find(piece => piece.id === id);

function movedBy(classId: ClassId, piece: CalendarPiece, kind: MoveKind, by: number, isSure: boolean): CalendarAnswer {
  const question = isSure ? null : askMove(classId, piece, kind, by);
  return question ? { question, done: null } : did(pieceMoved(classId, piece, kind, by));
}

/** A drag let go, or an arrow on a handle. */
export function calendarMoved(
  classId: ClassId,
  asked: WorkAsked,
  id: AssessmentId,
  kind: MoveKind,
  by: number,
  isSure: boolean,
): CalendarAnswer {
  const piece = pieceOf(classId, asked, id);
  return piece ? movedBy(classId, piece, kind, by, isSure) : NOTHING;
}

export type CalendarField = 'assigned' | 'due' | 'until';

/** A day typed in the selected bar's fields: assigned, due, or the last day for late work. '' takes a due date away. */
export function calendarTyped(
  classId: ClassId,
  asked: WorkAsked,
  id: AssessmentId,
  field: CalendarField,
  day: string,
  isSure: boolean,
): CalendarAnswer {
  const piece = pieceOf(classId, asked, id);
  if (!piece) return NOTHING;
  const { a, d } = piece;
  const to = dayOf(day);
  if (field === 'until') {
    if (!day) return NOTHING;
    const isNone = day <= dayOrNone(d); // a last day on the due date, or before it, is none
    return did(lateChosen(classId, piece, isNone ? 'stop' : 'until', isNone ? '' : day));
  }
  if (field === 'due' && !day) return movedBy(classId, piece, 'noDue', 0, isSure);
  if (to === null) return NOTHING;
  if (field === 'assigned') return movedBy(classId, piece, 'assigned', to - a, isSure);
  return movedBy(classId, piece, d === null ? 'setDue' : 'due', to - (d ?? a), isSure);
}

export interface CalendarMenuLine {
  /** `late:keep` and `module:<id>` name what they are for. */
  readonly id: string;
  readonly name: string;
  /** At its end: "Due Fri, Dec 11". */
  readonly hint: string;
  readonly lines: readonly CalendarMenuLine[];
}

export interface CalendarMenu {
  /** Over it: the title and its days. */
  readonly note: string;
  readonly groups: readonly (readonly CalendarMenuLine[])[];
}

const line = (id: string, name: string, hint = '', lines: readonly CalendarMenuLine[] = []): CalendarMenuLine => ({
  id,
  name,
  hint,
  lines,
});

function settingsOf(classId: ClassId, piece: CalendarPiece): readonly CalendarMenuLine[] {
  const late = readLateWork(classId)[piece.id];
  const modules = readModules(classId);
  const now = modules.find(({ id }) => id === piece.moduleId)?.name ?? LABELS.noModule;
  const to = [line('module:', LABELS.noModule), ...modules.map(({ id, name }) => line(`module:${id}`, name))];
  return [
    ...(piece.takesWork && piece.d !== null && late
      ? [
          line(
            'late',
            LABELS.lateWork,
            late.words,
            late.choices.map(({ id, name }) => line(id === 'until' && !late.until ? 'giveUntil' : `late:${id}`, name)),
          ),
        ]
      : []),
    ...(modules.length ? [line('module', LABELS.module, now, to)] : []),
  ];
}

/** What there is to do with a bar. What doesn't apply is left out. */
export function calendarMenu(classId: ClassId, asked: WorkAsked, id: AssessmentId): CalendarMenu | null {
  const piece = pieceOf(classId, asked, id);
  if (!piece) return null;
  const { d } = piece;
  const groups = [
    [
      ...(isClosed(classId, id) ? [line('reopen', LABELS.reopen)] : []),
      line('open', LABELS.open),
      line('duplicate', LABELS.duplicate),
    ],
    settingsOf(classId, piece),
    d === null
      ? []
      : [
          line('later', LABELS.weekLater, `Due ${dayWords(d + 7)}`),
          line('earlier', LABELS.weekEarlier, `Due ${dayWords(d - 7)}`),
          // One with no date assigned would have neither date, and leave the calendar.
          ...(piece.hasNoAssigned ? [] : [line('removeDue', LABELS.removeDue)]),
        ],
    [line('hide', LABELS.hidePiece)],
    [line('delete', LABELS.delete)],
  ];
  return { note: `${piece.title || 'Untitled'}: ${menuDays(piece)}`, groups: groups.filter(group => group.length) };
}

const MOVES: Readonly<Record<string, readonly [MoveKind, number]>> = {
  later: ['move', 7],
  earlier: ['move', -7],
  removeDue: ['noDue', 0],
};

function lateOrModule(classId: ClassId, piece: CalendarPiece, does: string, to: string): CalendarAnswer {
  if (does === 'module') {
    const module = readModules(classId).find(({ id }) => id === to);
    return did(moduleChosen(classId, piece, module ?? { id: '', name: LABELS.noModule }));
  }
  const late = readLateWork(classId)[piece.id];
  const choice = late?.choices.find(({ id }) => id === to);
  return choice ? did(lateChosen(classId, piece, choice.id, late?.until)) : NOTHING;
}

/** A line of a bar's menu, or a choice of Late Work in its fields. Open and Delete are the page's to do, and
 * so is Until a Day… with no day yet. */
export function calendarChose(
  classId: ClassId,
  asked: WorkAsked,
  id: AssessmentId,
  chosen: string,
  isSure: boolean,
): CalendarAnswer {
  const piece = pieceOf(classId, asked, id);
  if (!piece) return NOTHING;
  const move = MOVES[chosen];
  if (move) return movedBy(classId, piece, move[0], move[1], isSure);
  if (chosen === 'reopen') return did(lateChosen(classId, piece, 'keep'));
  if (chosen === 'hide') return did(pieceHidden(classId, piece));
  if (chosen === 'duplicate') {
    duplicateWork(classId, id);
    return NOTHING;
  }
  const at = chosen.indexOf(':');
  return at < 0 ? NOTHING : lateOrModule(classId, piece, chosen.slice(0, at), chosen.slice(at + 1));
}

/** Shows a hidden one again, or with null every one. */
export const calendarShown = (classId: ClassId, piece: CalendarHiddenPiece | null): CalendarDone | null =>
  piecesShown(classId, piece);
interface CalendarHiddenPiece {
  readonly id: AssessmentId;
  readonly title: string;
}

export const calendarNoDue = (classId: ClassId): CalendarDone | null => noDueToggled(classId);
export const calendarModule = (classId: ClassId, id: ModuleId, isHidden: boolean): void =>
  hideModule(classId, id, isHidden);

/** "2026-12", where the class is. */
export const calendarToday = (classId: ClassId): string => readToday(classId).slice(0, 7);

export const calendarIso = (day: number): string => isoOf(day);

export const isNoSchool = (classId: ClassId, day: number): boolean => readNoSchool(classId).includes(day);

/** "Fri, Dec 4", which an Undo that comes too late names. */
export const calendarDayName = (day: number): string => dayWords(day);

/** Marks the day, and offers it to the teacher's other classes, or puts school back on it. */
export const noSchoolPressed = (classId: ClassId, day: number): string =>
  startTalk(async talk => {
    if (isNoSchool(classId, day)) {
      const back = markSchool(classId, day);
      if (back) talk.tell(back.words, back.change);
      return '';
    }
    const elsewhere = await readNoSchoolElsewhere(classId, day);
    const { button, on }: Pick<TalkAnswer, 'button' | 'on'> = elsewhere.length
      ? await talk.ask({
          title: `No School on ${dayWords(day)}`,
          message: LABELS.otherClasses,
          parts: elsewhere.map(({ classId: id, name, count }) =>
            talkPart(id, name, {
              isOn: false,
              notes: [`${count} ${count === 1 ? 'Due Date Moves' : 'Due Dates Move'}`],
            }),
          ),
          buttons: [
            { id: 'cancel', name: LABELS.cancel, look: 'cancel' },
            { id: 'yes', name: LABELS.noSchool, look: 'main' },
          ],
        })
      : { button: 'yes', on: [] };
    if (button !== 'yes') return '';
    const others = elsewhere.filter(each => on.includes(each.classId)).map(each => each.classId);
    const done = markNoSchool([classId, ...others], day);
    if (done) talk.tell(done.words, done.change);
    return '';
  });
