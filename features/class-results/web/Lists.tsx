import type { ReactNode } from 'react';
import { useState } from 'react';
import { readObservationsOn } from '../../../data-api/observations.ts';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { Standing } from '../../../data-api/results.ts';
import { readBelow, readFeedback } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LevelDot } from '../../../ui/LevelBar.tsx';
import { Missing } from '../../../ui/StatusMark.tsx';
import { LABELS } from '../model/labels.ts';
import { feedbackShare } from '../model/folds.ts';
import type { Pick } from '../model/picks.ts';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import { seen } from '../model/seen.ts';
import { withoutName } from '../model/words.ts';
import css from './Lists.module.css';
import { useResults } from './resultsContext.ts';
import { Column, Columns, Section, TextButton, TextLink, Track } from './Section.tsx';
import { NameChips, ObserveButton, StudentLink, StudentList } from './StudentList.tsx';

/** Under the charts: whom to follow up with on the left, and what has been written on the right. */
export function Lists(props: {
  readonly standing: Standing;
  readonly picked: Pick | null;
  readonly onClear: () => void;
}) {
  const { picked } = props;
  return (
    <Columns count={2}>
      <Column>
        {picked ? <PickedList key={picked.key} pick={picked} onClear={props.onClear} /> : <BelowList />}
        <MissingList ids={props.standing.missing} />
      </Column>
      <Column>
        <Feedback />
        <Seen />
      </Column>
    </Columns>
  );
}

/** The students in the part of the chart that is picked. */
export function PickedList(props: {
  readonly pick: Pick;
  readonly onClear: () => void;
  readonly beside?: Parameters<typeof StudentList>[0]['beside'];
}) {
  const { title, students } = props.pick;
  return (
    <Section
      title={title}
      count={students.length}
      aside={<TextButton onPress={props.onClear}>{LABELS.clear}</TextButton>}
    >
      <StudentList ids={students} isLong {...(props.beside && { beside: props.beside })} />
      <ObserveButton ids={students} />
    </Section>
  );
}

function BelowList() {
  const { classId, assessmentId } = useResults();
  const below = useDoor(() => readBelow(classId, assessmentId));
  if (!below.length) return null;
  const ids = below.map(({ studentId }) => studentId);
  const beside = (id: (typeof ids)[number]): ReactNode => {
    const row = below.find(({ studentId }) => studentId === id);
    return (
      row && (
        <>
          <b className={css['score']} data-level={row.level}>
            {row.isMissing ? <Missing /> : row.text}
          </b>
          <span className={css['level']}>
            <LevelDot level={row.level} />
            {row.name}
          </span>
        </>
      )
    );
  };
  return (
    <Section title={LABELS.belowProficient} count={below.length}>
      <StudentList ids={ids} isLong beside={beside} />
      <ObserveButton ids={ids} />
    </Section>
  );
}

function MissingList({ ids }: { readonly ids: Standing['missing'] }) {
  if (!ids.length) return null;
  return (
    <Section title={LABELS.missing} count={ids.length}>
      <StudentList ids={ids} beside={() => <Missing />} />
    </Section>
  );
}

function Feedback() {
  const { classId, assessmentId } = useResults();
  const feedback = useDoor(() => readFeedback(classId, assessmentId));
  const { without } = feedback;
  const [showsWithout, setShowsWithout] = useState(false);
  const share = feedbackShare(feedback);
  if (!share) return null;
  return (
    <Section title={LABELS.feedback} count={share.count}>
      <Track fill={share.fill} />
      {without.length > 0 && (
        <TextButton isOpen={showsWithout} onPress={() => setShowsWithout(!showsWithout)}>
          {withoutName(without.length, showsWithout)}
        </TextButton>
      )}
      {showsWithout && without.length > 0 && <NameChips ids={without} />}
    </Section>
  );
}

/** Observations about this work. */
export function Seen() {
  const { classId, assessmentId, students, observationsPage } = useResults();
  const all = useDoor(() => readObservationsOn(classId, assessmentId));
  const { uncovered, toggle } = useUncovered();
  const some = seen(all, students, uncovered);
  if (!some) return null;
  return (
    <Section
      title={LABELS.observations}
      count={some.count}
      aside={<TextLink href={observationsPage}>{LABELS.seeAll}</TextLink>}
    >
      {some.newest.map(({ id, student, mark, type, text, isPrivate, isCovered }) => (
        <div key={id} className={css['seen']}>
          <span className={css['type']} role="img" aria-label={type}>
            {mark}
          </span>
          <span>
            <StudentLink student={student} isStrong />{' '}
            {isPrivate ? (
              <PrivateWords name={student.name} {...{ text, isCovered }} onToggle={() => toggle(id)} />
            ) : (
              text
            )}
          </span>
        </div>
      ))}
    </Section>
  );
}
