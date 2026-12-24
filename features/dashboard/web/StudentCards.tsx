import { useMemo, useRef } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readStudents, setFlagged } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import type { ColumnChip as Chip, PupilCard as Card } from '../model/students.ts';
import { readStudentCards } from '../model/students.ts';
import { NoMatches } from './NoMatches.tsx';
import css from './StudentCards.module.css';
import type { StudentsProps } from './Students.tsx';
import { useSlide } from './useSlide.ts';
import { useCalmRest } from './useWhenFree.ts';

/** Read again a moment after the scores stop changing, and at once for a flag. */
function useCards(classId: ClassId, { search, show, sort }: StudentsProps['picks']) {
  'use no memo';
  const rest = useCalmRest();
  const students = useDoor(() => readStudents(classId, 'lastName'));
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `rest` and `students` say when to read again
  return useMemo(() => readStudentCards(classId, search, show, sort), [rest, students, classId, search, show, sort]);
}

export function StudentCards({ classId, picks, studentPage }: StudentsProps) {
  const { cards, areBars } = useCards(classId, picks);
  const list = useRef<HTMLUListElement>(null);
  useSlide(list, picks.sort);
  if (!cards.length) return <NoMatches />;
  return (
    <ul ref={list} className={css['cards']}>
      {cards.map(card => (
        <li key={card.id} className={css['card']} data-flagged={card.flagged || undefined}>
          <Head card={card} page={studentPage(card.id)} />
          <Strip chips={card.chips} areBars={areBars} page={studentPage(card.id, 'comps')} />
          <Foot classId={classId} card={card} evidence={studentPage(card.id, 'evidence')} />
        </li>
      ))}
    </ul>
  );
}

const ARROWS = { rising: '↑', falling: '↓', steady: '→' };

function Head({ card, page }: { readonly card: Card; readonly page: string }) {
  const { designations, level } = card;
  return (
    <div className={css['head']}>
      <StudentPicture initials={card.initials} colour={card.colour} />
      <div className={css['who']}>
        <a className={css['name']} href={page} title={card.name}>
          {card.name}
        </a>
        {designations.map(({ code, words, isLowIncidence }) => (
          <span key={code} className={css['designation']} data-low={isLowIncidence || undefined} title={words}>
            {code}
          </span>
        ))}
        {designations.some(({ needsIep }) => needsIep) && <span className={css['iep']}>IEP</span>}
        {designations.some(({ isModified }) => isModified) && <span className={css['mod']}>MOD</span>}
      </div>
      <span
        className={css['grade']}
        data-level={level}
        role="img"
        aria-label={card.spokenGrade}
        title={card.word || undefined}
      >
        {card.shape} {card.grade}
      </span>
      <span
        className={css['trend']}
        data-trend={card.trend}
        role="img"
        aria-label={card.trendWords}
        title={card.trendWords}
      >
        {ARROWS[card.trend]}
      </span>
    </div>
  );
}

/** A chip for each competency or folder, or a thin bar for each when there are many. All open Competencies. */
function Strip(props: { readonly chips: readonly Chip[]; readonly areBars: boolean; readonly page: string }) {
  const { chips, areBars, page } = props;
  return (
    <div className={css['strip']} data-bars={areBars || undefined}>
      {chips.map(({ key, code, level, lines: [name = '', ...known] }) => (
        <a
          key={key}
          className={css['chip']}
          data-level={level}
          href={page}
          tabIndex={areBars ? -1 : undefined}
          aria-label={`${name}: ${known.join('. ')}`}
        >
          {!areBars && code}
          <span className={css['tip']} aria-hidden="true">
            <b>{name}</b>
            {known.map(line => (
              <span key={line}>{line}</span>
            ))}
          </span>
        </a>
      ))}
    </div>
  );
}

function Foot(props: { readonly classId: ClassId; readonly card: Card; readonly evidence: string }) {
  const { classId, card } = props;
  const { id, flagged, observed, missing, notAssessed } = card;
  const flagWords = flagged ? LABELS.unflag : LABELS.flag;
  const several = notAssessed === 1 ? 'competency has' : 'competencies have';
  return (
    <div className={css['foot']}>
      <button
        type="button"
        className={css['flag']}
        aria-pressed={flagged}
        aria-label={`${flagWords}: ${card.name}`}
        title={flagWords}
        onClick={() => setFlagged(classId, id, !flagged)}
      >
        {flagged ? '⚑' : '⚐'}
      </button>
      <a className={css['observed']} href={props.evidence} tabIndex={-1}>
        {observed.types.length > 0 && (
          <span className={css['dots']} role="img" aria-label={observed.spokenTypes}>
            {observed.types.map((type, i) => (
              <span key={i} className={css['dot']} data-type={type ?? 'none'} />
            ))}
          </span>
        )}
        <span className={css['when']} data-old={observed.isOld || undefined}>
          {observed.words}
        </span>
        {observed.count && <span>{observed.count}</span>}
      </a>
      {missing > 0 && (
        <span className={css['missing']} title={`${missing} labelled Missing`}>
          {'⚠︎'}
          {missing}
        </span>
      )}
      {notAssessed > 0 && (
        <span className={css['notAssessed']} title={`${notAssessed} ${several} no scored work yet`}>
          {notAssessed} not assessed
        </span>
      )}
    </div>
  );
}
