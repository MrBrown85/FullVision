import { useState } from 'react';
import type { StudentCard } from '../../../data-api/cards.ts';
import { readUntil } from '../../../data-api/cards.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { mayChangeStudents } from '../../../data-api/pageStudents.ts';
import { readPageSwitches } from '../../../data-api/pageSwitches.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { FilterId } from '../model/cards.ts';
import {
  cardFor,
  cardSaid,
  filterChoices,
  hasHandedOut,
  heldSaid,
  makeSaid,
  outcomeSaid,
  statusSaid,
  toMake,
} from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import { gradeSaid, sentSaid } from '../model/studentPage.ts';
import { CardsUntil } from './CardsUntil.tsx';
import parts from './Parts.module.css';
import { PickedBar } from './PickedBar.tsx';
import { StickerRow } from './StickerSheets.tsx';
import css from './StudentPageTab.module.css';
import type { TabProps } from './TabProps.ts';
import type { CardsHere } from './useCards.ts';
import type { Making } from './useMakeCards.tsx';
import { useRead } from './useRead.ts';

interface Props extends TabProps {
  readonly students: readonly PageStudent[];
  readonly cards: CardsHere;
  readonly making: Making;
  readonly filter: FilterId;
  readonly onFilter: (filter: FilterId) => void;
  readonly opened: StudentId | null;
  readonly onOpen: (id: StudentId, button: HTMLElement) => void;
}

/** Students: the buttons for their cards, then each one with their card, their work, and what their page shows. */
export function PageStudents(props: Props) {
  const { of, ask, students, cards, filter, onFilter } = props;
  const { extras } = useDoor(() => readPageSwitches(of.id));
  const mayChange = useDoor(() => mayChangeStudents(of.id));
  const [ticked, setTicked] = useState<readonly StudentId[]>([]);
  const has = { questions: extras?.reflect === true, exceptions: mayChange };
  const choices = filterChoices(cards.cards ?? [], students, has);
  const chosen = choices.find(({ id }) => id === filter) ?? choices[0];
  const shown = chosen?.students ?? [];
  // Only those on the screen: a change never reaches a student the teacher can't see.
  const picked = shown.filter(({ id }) => ticked.includes(id));
  return (
    <section className={parts['card']} aria-labelledby="page-students">
      <Head {...props} />
      <Notes cards={cards} students={students} />
      <CardsUntil classId={of.id} cards={cards} />
      <StickerRow of={of} ask={ask} />
      {cards.cards && students.length > 0 && (
        <>
          <div className={parts['row']} role="group" aria-label={PAGE_LABELS.show}>
            {choices.map(({ id, name, look, students: those }) => (
              <button
                key={id}
                type="button"
                className={css['chip']}
                data-look={those.length ? look : undefined}
                aria-pressed={id === chosen?.id}
                onClick={() => {
                  setTicked([]);
                  onFilter(id);
                }}
              >
                {name} {those.length}
              </button>
            ))}
          </div>
          {picked.length > 0 && <PickedBar {...props} {...{ picked, mayChange }} onClear={() => setTicked([])} />}
          {shown.length ? (
            <List {...props} {...{ shown, ticked, mayChange }} onTick={setTicked} />
          ) : (
            <p role="status" className={parts['hint']}>
              {chosen?.none}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function Head({ students, cards, making }: Props) {
  const { isBusy, held, hasFailed } = cards;
  const list = cards.cards;
  const count = list ? toMake(list, students).length : 0;
  const locked = list?.filter(card => card.locked).length ?? 0;
  const button = (name: string, onPress: () => void, isOff = isBusy) => (
    <button type="button" className={parts['outline']} disabled={isOff} onClick={onPress}>
      {name}
    </button>
  );
  return (
    <div className={parts['between']}>
      <div>
        <h2 id="page-students" tabIndex={-1} className={parts['title']}>
          Students
        </h2>
        <p className={parts['hint']}>{PAGE_LABELS.aboutList}</p>
      </div>
      <div className={parts['row']}>
        {hasFailed && button(LABELS.tryAgain, cards.readAgain)}
        {held && button(PAGE_LABELS.printAgain, making.printAgain, false)}
        {locked > 1 && button(PAGE_LABELS.unlockAll, cards.unlockAll)}
        {list && hasHandedOut(list, students) && button(PAGE_LABELS.newCodes, making.newCodes)}
        {count > 0 && (
          <button type="button" className={parts['main']} disabled={isBusy} onClick={making.makeNew}>
            {makeSaid(count)}
          </button>
        )}
      </div>
    </div>
  );
}

/** Where the cards stand: being made, printed, or what went wrong. */
function Notes({ cards, students }: Pick<Props, 'cards' | 'students'>) {
  const { doing, held, hasFailed, problem, named } = cards;
  const list = cards.cards;
  const lines = [
    doing === 'making' && PAGE_LABELS.makingCards,
    held && heldSaid(held.cards.length, held.isShown),
    problem,
    hasFailed && PAGE_LABELS.couldNotLoad,
    !list && !hasFailed && PAGE_LABELS.loadingCards,
    list && !students.length && PAGE_LABELS.noStudents,
    ...(list && named.length && doing !== 'making'
      ? doing === 'reading'
        ? [!held && PAGE_LABELS.checkingCards]
        : outcomeSaid(list, students, named)
      : []),
  ].flatMap(line => line || []);
  return (
    <div role="status">
      {lines.map(line => (
        <p key={line} className={parts['hint']}>
          {line}
        </p>
      ))}
    </div>
  );
}

interface ListProps extends Props {
  readonly shown: readonly PageStudent[];
  readonly ticked: readonly StudentId[];
  readonly mayChange: boolean;
  readonly onTick: (ids: readonly StudentId[]) => void;
}

function List(props: ListProps) {
  const { shown, ticked, onTick, mayChange } = props;
  const areAll = shown.every(({ id }) => ticked.includes(id));
  return (
    <div className={css['scroll']}>
      <table className={css['list']}>
        <thead>
          <tr>
            <th scope="col">
              <input
                type="checkbox"
                aria-label={PAGE_LABELS.selectAllShown}
                checked={areAll}
                onChange={() => onTick(areAll ? [] : shown.map(({ id }) => id))}
              />
            </th>
            <th scope="col">{PAGE_LABELS.student}</th>
            <th scope="col">{PAGE_LABELS.card}</th>
            <th scope="col">{PAGE_LABELS.status}</th>
            <th scope="col">{PAGE_LABELS.workSent}</th>
            {mayChange && <th scope="col">{PAGE_LABELS.overallGrade}</th>}
            <th scope="col" aria-label={PAGE_LABELS.unlock} />
          </tr>
        </thead>
        <tbody>
          {shown.map(student => (
            <StudentRow key={student.id} {...props} student={student} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StudentRow({
  student,
  of,
  cards,
  ticked,
  onTick,
  mayChange,
  opened,
  onOpen,
}: ListProps & { readonly student: PageStudent }) {
  const { id, name } = student;
  const { today } = useRead(() => readUntil(of.id));
  const classShows = useDoor(() => readPageSwitches(of.id).extras?.overall === true);
  const card = cardFor(cards.cards ?? [], student);
  const status = statusSaid(card, today);
  const isOn = ticked.includes(id);
  return (
    <tr data-on={isOn || opened === id || undefined}>
      <td>
        <input
          type="checkbox"
          aria-label={`Select ${name}`}
          checked={isOn}
          onChange={() => onTick(isOn ? ticked.filter(each => each !== id) : [...ticked, id])}
        />
      </td>
      <th scope="row">
        <button
          type="button"
          className={css['name']}
          aria-expanded={opened === id}
          onClick={event => onOpen(id, event.currentTarget)}
        >
          {name}
        </button>
      </th>
      <td>{cardSaid(card)}</td>
      <td className={css['status']} data-look={status.look}>
        {status.words}
      </td>
      <td>{sentSaid(student)}</td>
      {mayChange && <td>{gradeSaid(student, classShows)}</td>}
      <td>
        <Unlock name={name} card={card} cards={cards} />
      </td>
    </tr>
  );
}

const Unlock = (props: { readonly name: string; readonly card: StudentCard | null; readonly cards: CardsHere }) => {
  const { name, card, cards } = props;
  if (!card?.locked) return null;
  return (
    <button
      type="button"
      className={parts['link']}
      aria-label={`Unlock ${name}’s Card`}
      disabled={cards.isBusy}
      onClick={() => cards.unlock(card.id)}
    >
      {PAGE_LABELS.unlock}
    </button>
  );
};
