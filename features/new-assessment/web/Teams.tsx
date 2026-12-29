import { useState } from 'react';
import type { WorkTogether } from '../../../data-api/assessmentFields.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import button from '../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { Stepper } from '../../../ui/Stepper.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { useDragTo } from '../../../ui/useDragTo.ts';
import { useGlide } from '../../../ui/useGlide.ts';
import { countOf, LABELS } from '../model/labels.ts';
import type { TeamCard } from '../model/together.ts';
import { byHand, chosenOf, dealt, listsOf, moved, sizeWords, teamCards, withGroupCount } from '../model/together.ts';
import css from './Teams.module.css';
import type { Form } from './useNewAssessment.tsx';

/** What is done to them, and the last move, which can be taken back. */
function useTeams(form: Form, students: readonly Student[]) {
  const { together } = form.draft;
  const [isByHand, setIsByHand] = useState(listsOf(together).length > 0);
  const [last, setLast] = useState<{ readonly words: string; readonly before: WorkTogether } | null>(null);
  const cards = teamCards(together, students);
  const set = (next: WorkTogether, isHand = isByHand) => {
    form.change({ together: next });
    setIsByHand(isHand);
    setLast(null);
  };
  const move = (id: StudentId, to: number | null) => {
    const student = students.find(one => one.id === id);
    const [from, card] = [cards.find(one => one.students.some(each => each.id === id)), cards.find(c => c.at === to)];
    if (!student || from?.at === to) return;
    set(moved(together, id, to), true);
    setLast({ words: `${student.name} moved to ${card?.name ?? LABELS.unassigned}.`, before: together });
  };
  return { together, isByHand, last, cards, set, move };
}

/** The pairs or groups: dealt, or filled by dragging students into them or by each one's menu. */
export function Teams({ form, students }: { readonly form: Form; readonly students: readonly Student[] }) {
  const { together, isByHand, last, cards, set, move } = useTeams(form, students);
  const isPairs = together.way === 'pair';
  const way = (words: string, isOn: boolean, go: () => void) => (
    <button type="button" className={button['outline']} aria-pressed={isOn} onClick={go}>
      {words}
    </button>
  );
  return (
    <section className={css['panel']} aria-label={isPairs ? LABELS.pairStudents : LABELS.groupStudents}>
      <header className={css['head']}>
        <b>{isPairs ? LABELS.pairStudents : LABELS.groupStudents}</b>
        <span role="status">
          {last?.words}{' '}
          {last && (
            <button type="button" className={css['undo']} onClick={() => set(last.before)}>
              {SHARED.undo}
            </button>
          )}
        </span>
        <span className={css['ways']}>
          {way(isPairs ? LABELS.randomPairs : LABELS.randomize, !isByHand, () => set(dealt(together, students), false))}
          {way(LABELS.manual, isByHand, () => set(byHand(together, students), true))}
        </span>
      </header>
      {!isPairs && (
        <GroupCount
          together={together}
          students={chosenOf(students, together).length}
          onStep={by => set(withGroupCount(together, by, students, isByHand))}
        />
      )}
      {listsOf(together).length ? (
        <Cards cards={cards} onMove={move} />
      ) : (
        <p className={css['none']}>{isPairs ? LABELS.startPairs : LABELS.startGroups}</p>
      )}
    </section>
  );
}

function GroupCount(props: {
  readonly together: WorkTogether;
  readonly students: number;
  readonly onStep: (by: -1 | 1) => void;
}) {
  const { groupCount } = props.together;
  return (
    <div className={css['count']}>
      <span>{LABELS.groupCount}</span>
      <Stepper
        label={LABELS.groupCount}
        less={LABELS.oneFewer}
        more={LABELS.oneMore}
        text={String(groupCount)}
        isLeast={groupCount <= 2}
        onStep={props.onStep}
      />
      <span>{sizeWords(props.together, props.students)}</span>
    </div>
  );
}

/** The name of the place for students in no team, for a drag. */
const UNASSIGNED = 'none';

function Cards(props: {
  readonly cards: readonly TeamCard[];
  readonly onMove: (id: StudentId, to: number | null) => void;
}) {
  const { cards, onMove } = props;
  const { held, dragOf } = useDragTo<StudentId>((id, place) => onMove(id, place === UNASSIGNED ? null : Number(place)));
  const { list } = useGlide(cards.map(({ students }) => students.map(({ id }) => id).join(',')).join('|'));
  const places = cards.some(({ at }) => at === null)
    ? cards
    : [...cards, { at: null, name: LABELS.unassigned, students: [] }];
  return (
    <div ref={list} className={css['cards']}>
      {cards.map(card => (
        <section
          key={card.name}
          className={css['card']}
          aria-label={card.name}
          data-place={card.at ?? UNASSIGNED}
          data-over={held?.over === String(card.at ?? UNASSIGNED) || undefined}
        >
          <header>
            <span>{card.name}</span> <span>{countOf(card.students.length, 'student')}</span>
          </header>
          {card.students.map(({ id, name, initials, colour }) => (
            <div
              key={id}
              className={css['member']}
              data-student={id}
              data-held={held?.id === id || undefined}
              {...dragOf(id)}
            >
              <StudentPicture initials={initials} colour={colour} isSmall />
              <span className={css['name']}>{name}</span>
              <ActionMenu
                label={`${LABELS.moveTo} ${name}`}
                actions={places
                  .filter(({ at }) => at !== card.at)
                  .map(place => ({ name: place.name, onChoose: () => onMove(id, place.at) }))}
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
