import { useRef, useState } from 'react';
import { dayWords } from '../../../../data-api/dayNumbers.ts';
import type { ClassId } from '../../../../data-api/ids.ts';
import type { NoSchoolElsewhere, NoSchoolTold } from '../../../../data-api/noSchool.ts';
import { markNoSchool, markSchool, readNoSchool, readNoSchoolElsewhere } from '../../../../data-api/noSchool.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Answers, Box } from '../../../../ui/Box.tsx';
import type { Point } from '../../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../../ui/PointMenu.tsx';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import css from './Calendar.module.css';
import type { CalendarPage } from './useCalendar.ts';

/** No School on a day, put on or taken off. Null for the other classes till they are read and one has school that day. */
function useNoSchool(page: CalendarPage, day: number, onClose: () => void) {
  const { classId } = usePage();
  const isOff = useDoor(() => readNoSchool(classId).includes(day));
  const [others, setOthers] = useState<readonly NoSchoolElsewhere[] | null>(null);
  const isReading = useRef(false);
  const done = (told: NoSchoolTold | null) => {
    onClose();
    if (told) page.history.push({ ...told, title: dayWords(day), piece: null });
  };
  const mark = async () => {
    if (isReading.current) return;
    isReading.current = true;
    const elsewhere = await readNoSchoolElsewhere(classId, day);
    if (elsewhere.length) setOthers(elsewhere);
    else done(markNoSchool([classId], day));
  };
  const failed = (failure: unknown) => {
    onClose();
    reportError(failure);
  };
  return {
    isOff,
    others,
    change: () => (isOff ? done(markSchool(classId, day)) : void mark().catch(failed)),
    answer: (ids: readonly ClassId[] | null) => (ids ? done(markNoSchool([classId, ...ids], day)) : onClose()),
    /** The menu asks to close once a line is chosen too. It stays while the classes are read: closed, it asks about none. */
    close: () => {
      if (!isReading.current) onClose();
    },
  };
}

/** A school day's menu: No School on it, or a new assessment. */
export function DayMenu(props: {
  readonly page: CalendarPage;
  readonly day: number;
  readonly at: Point;
  readonly onNew: (from: number, to: number) => void;
  readonly onClose: () => void;
}) {
  const { day, onClose } = props;
  const { isOff, others, change, answer, close } = useNoSchool(props.page, day, onClose);
  if (others) return <Elsewhere day={day} others={others} onAnswer={answer} />;
  return (
    <PointMenu
      label={dayWords(day)}
      at={props.at}
      groups={[
        [
          {
            id: 'school',
            name: isOff ? LABELS.schoolThisDay : LABELS.noSchoolThisDay,
            icon: isOff ? 'calendar' : 'dateNone',
          },
          { id: 'new', name: LABELS.newThisDay, icon: 'plus' },
        ],
      ]}
      isByKey
      onChoose={id => {
        if (id === 'school') return change();
        onClose();
        props.onNew(day, day);
      }}
      onClose={close}
    />
  );
}

/** The same day for the teacher's other classes, each with how many due dates would move (Colin, 2026-12-23). */
function Elsewhere(props: {
  readonly day: number;
  readonly others: readonly NoSchoolElsewhere[];
  readonly onAnswer: (classes: readonly ClassId[] | null) => void;
}) {
  const [ticked, setTicked] = useState<readonly ClassId[]>([]);
  return (
    <Box title={`No School on ${dayWords(props.day)}`} onClose={() => props.onAnswer(null)}>
      <div className={css['elsewhere']}>
        <p>{LABELS.otherClasses}</p>
        {props.others.map(({ classId, name, count }) => (
          <label key={classId}>
            <input
              type="checkbox"
              checked={ticked.includes(classId)}
              onChange={({ target }) =>
                setTicked(target.checked ? [...ticked, classId] : ticked.filter(id => id !== classId))
              }
            />
            <span>{name}</span>
            <span className={css['count']}>
              {count} {count === 1 ? 'Due Date Moves' : 'Due Dates Move'}
            </span>
          </label>
        ))}
      </div>
      <Answers
        yes={LABELS.noSchool}
        no={LABELS.cancel}
        first="yes"
        onAnswer={isYes => props.onAnswer(isYes ? ticked : null)}
      />
    </Box>
  );
}
