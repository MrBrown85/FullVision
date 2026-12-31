import { duplicateWork } from '../../../../data-api/classCopies.ts';
import { dayWords } from '../../../../data-api/dayNumbers.ts';
import { readModules } from '../../../../data-api/competencies.ts';
import { readLateWork } from '../../../../data-api/lateWork.ts';
import type { Point } from '../../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../../ui/PointMenu.tsx';
import { isClosed, menuDays } from '../../model/calendar.ts';
import { lateChosen, moduleChosen, pieceHidden } from '../../model/calendarAct.ts';
import type { CalendarPiece } from '../../model/calendarLayout.ts';
import { LABELS } from '../../model/labels.ts';
import type { PageShared } from '../pageContext.ts';
import { usePage } from '../pageContext.ts';
import css from './Calendar.module.css';
import type { CalendarPage } from './useCalendar.ts';

const LATE = 'late:';
const MODULE = 'module:';

/** What there is to do with a bar. What doesn't apply is left out. */
export function BarMenu(props: {
  readonly page: CalendarPage;
  readonly piece: CalendarPiece;
  readonly at: Point;
  readonly onClose: () => void;
}) {
  const { page, piece, onClose } = props;
  const shared = usePage();
  const { classId, ways } = shared;
  const remove = async () => {
    if (await shared.deleteWork(piece.id)) document.querySelector<HTMLElement>('[data-go-today]')?.focus();
  };
  const choose = (id: string) => {
    onClose();
    const { history, move } = page;
    if (id === 'reopen') history.push(lateChosen(classId, piece, 'keep'));
    else if (id === 'open') ways.go(ways.editPage(piece.id));
    else if (id === 'duplicate') duplicateWork(classId, piece.id);
    else if (id === 'later') move(piece, 'move', 7);
    else if (id === 'earlier') move(piece, 'move', -7);
    else if (id === 'removeDue') move(piece, 'noDue', 0);
    else if (id === 'hide') history.push(pieceHidden(classId, piece));
    else if (id === 'delete') void remove().catch(reportError);
    else if (id.startsWith(LATE)) chooseLate(shared, page, piece, id.slice(LATE.length));
    else if (id.startsWith(MODULE)) chooseModule(shared, page, piece, id.slice(MODULE.length));
  };
  return (
    <PointMenu
      label={`Actions for ${piece.title || 'Untitled'}`}
      at={props.at}
      note={
        <>
          <span className={css['menuSwatch']} style={{ '--bar': piece.colour || undefined }} />
          {`${piece.title || 'Untitled'}: ${menuDays(piece)}`}
        </>
      }
      groups={groupsOf(classId, piece)}
      isByKey
      onChoose={choose}
      onClose={onClose}
    />
  );
}

const LAST = [
  [{ id: 'hide', name: LABELS.hidePiece, icon: 'hide' as const }],
  [{ id: 'delete', name: LABELS.delete, icon: 'trash' as const, isDanger: true }],
];

function groupsOf(classId: PageShared['classId'], piece: CalendarPiece) {
  const { d } = piece;
  const late = readLateWork(classId)[piece.id];
  const modules = readModules(classId);
  const now = modules.find(({ id }) => id === piece.moduleId)?.name ?? LABELS.noModule;
  return [
    [
      ...(isClosed(classId, piece.id)
        ? [{ id: 'reopen', name: LABELS.reopen, icon: 'unlock' as const, isStrong: true }]
        : []),
      { id: 'open', name: LABELS.open, icon: 'edit' as const },
      { id: 'duplicate', name: LABELS.duplicate, icon: 'copy' as const },
    ],
    [
      ...(piece.takesWork && d !== null && late
        ? [
            {
              id: 'late',
              name: LABELS.lateWork,
              icon: 'late' as const,
              hint: late.words,
              lines: [late.choices.map(({ id, name }) => ({ id: LATE + id, name }))],
            },
          ]
        : []),
      ...(modules.length
        ? [
            {
              id: 'module',
              name: LABELS.module,
              icon: 'folder' as const,
              hint: now,
              lines: [
                [{ id: MODULE, name: LABELS.noModule }, ...modules.map(({ id, name }) => ({ id: MODULE + id, name }))],
              ],
            },
          ]
        : []),
    ],
    d === null
      ? []
      : [
          { id: 'later', name: LABELS.weekLater, icon: 'dateLater' as const, hint: `Due ${dayWords(d + 7)}` },
          { id: 'earlier', name: LABELS.weekEarlier, icon: 'dateEarlier' as const, hint: `Due ${dayWords(d - 7)}` },
          // One with no date assigned would have neither date, and leave the calendar.
          ...(piece.hasNoAssigned ? [] : [{ id: 'removeDue', name: LABELS.removeDue, icon: 'dateNone' as const }]),
        ],
    ...LAST,
  ].filter(group => group.length);
}

function chooseLate(
  { classId }: PageShared,
  { history, giveDay }: CalendarPage,
  piece: CalendarPiece,
  late: string,
): void {
  const shown = readLateWork(classId)[piece.id];
  const choice = shown?.choices.find(({ id }) => id === late);
  if (choice?.id === 'until' && !shown?.until) return giveDay(piece.id);
  if (choice) history.push(lateChosen(classId, piece, choice.id, shown?.until));
}

function chooseModule({ classId }: PageShared, { history }: CalendarPage, piece: CalendarPiece, id: string): void {
  const module = readModules(classId).find(each => each.id === id);
  history.push(moduleChosen(classId, piece, module ?? { id: '', name: LABELS.noModule }));
}
