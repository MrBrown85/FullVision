import type { ReactNode } from 'react';
import { useState } from 'react';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import { markBlankCells } from '../../../data-api/blanks.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Completion } from '../../../data-api/results.ts';
import { readClassFigure, readCompletion } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Excused, Missing } from '../../../ui/StatusMark.tsx';
import { LABELS } from '../model/labels.ts';
import { arcs } from '../model/ring.ts';
import { completionParts, completionWords, MISSING_OR_EXCUSED } from '../model/words.ts';
import { Band } from './Band.tsx';
import type { BodyProps } from './body.ts';
import { Compare } from './Compare.tsx';
import css from './CompleteResults.module.css';
import { Seen } from './Lists.tsx';
import { useResults } from './resultsContext.ts';
import { Ring } from './Ring.tsx';
import { Column, Columns, Ruled, Section, TextButton } from './Section.tsx';
import { ListButton, NameChips, ObserveButton, StudentList } from './StudentList.tsx';

/** Work that is done or not: how much of the class has, and who hasn't. */
export function CompleteResults({ assessment, onMarked }: BodyProps) {
  const { classId, assessmentId } = useResults();
  const completion = useDoor(() => readCompletion(classId, assessmentId));
  const { complete } = completion;
  const [showsNames, setShowsNames] = useState(false);
  const mark = (status: BlankStatus) => {
    const count = markBlankCells(classId, assessmentId, completion.unmarked, status);
    if (count) onMarked(count, status);
  };
  return (
    <>
      <Band>
        <Share {...completion} />
        <Compare assessment={assessment} />
      </Band>
      <ToFollowUp {...completion} onMark={mark} />
      {complete.length > 0 && (
        <Ruled>
          <Section
            title={LABELS.complete}
            count={complete.length}
            aside={
              <TextButton isOpen={showsNames} onPress={() => setShowsNames(!showsNames)}>
                {showsNames ? LABELS.hideNames : LABELS.showNames}
              </TextButton>
            }
          >
            {showsNames && <NameChips ids={complete} />}
          </Section>
        </Ruled>
      )}
      <Ruled>
        <Seen />
      </Ruled>
    </>
  );
}

const Mark = ({ kind }: { readonly kind: 'done' | 'not' | 'blank' }) => (
  <span className={css['mark']} data-kind={kind} aria-hidden="true">
    {{ done: '✓', not: '✗', blank: '' }[kind]}
  </span>
);

const COLOURS = {
  complete: 'var(--mark-3)',
  incomplete: 'var(--mark-1)',
  unmarked: 'var(--text-3)',
  missing: 'var(--score-1-dark)',
  excused: 'var(--accent-purple)',
} as const;

function Share(completion: Completion) {
  const { classId, assessmentId } = useResults();
  const { text, level } = useDoor(() => readClassFigure(classId, assessmentId));
  const { complete, incomplete, unmarked, missing, excused } = completion;
  const parts = completionParts(completion);
  const slices = arcs(
    parts.map(({ count }) => count),
    52,
    2,
  );
  return (
    <div className={css['share']}>
      <Ring
        size={132}
        words={completionWords(completion)}
        middle={text || '—'}
        level={level}
        name={LABELS.classAverage}
      >
        <circle cx="66" cy="66" r="52" stroke="var(--divider-medium)" strokeWidth="16" />
        {parts.map(({ kind }, at) => {
          const arc = slices[at];
          return (
            arc && (
              <circle
                key={kind}
                cx="66"
                cy="66"
                r="52"
                stroke={COLOURS[kind]}
                strokeWidth="16"
                strokeDasharray={arc.dashes}
                strokeDashoffset={arc.offset}
              />
            )
          );
        })}
      </Ring>
      <div className={css['counts']}>
        <Count mark={<Mark kind="done" />} name={LABELS.complete} of={complete} />
        <Count mark={<Missing />} name={LABELS.missing} of={missing} />
        <Count mark={<Mark kind="not" />} name={LABELS.incomplete} of={incomplete} />
        <Count mark={<Excused />} name={LABELS.excused} of={excused} />
        <Count mark={<Mark kind="blank" />} name={LABELS.unmarked} of={unmarked} />
      </div>
    </div>
  );
}

const Count = (props: { readonly mark: ReactNode; readonly name: string; readonly of: readonly StudentId[] }) => (
  <div className={css['count']}>
    <span className={css['slot']}>{props.mark}</span>
    <span>{props.name}</span>
    <b>{props.of.length}</b>
  </div>
);

/** A list for each way of not having done it, side by side. */
function ToFollowUp(props: Completion & { readonly onMark: (status: BlankStatus) => void }) {
  const { incomplete, unmarked, missing, excused, onMark } = props;
  const gone = [...missing, ...excused];
  const count = [incomplete, unmarked, gone].filter(list => list.length).length;
  if (!count) return null;
  return (
    <Columns count={count}>
      {incomplete.length > 0 && (
        <Column>
          <Section title={LABELS.incomplete} count={incomplete.length}>
            <StudentList ids={incomplete} />
            <ObserveButton ids={incomplete} name="Record an Observation" />
          </Section>
        </Column>
      )}
      {unmarked.length > 0 && (
        <Column>
          <Section title={LABELS.unmarked} count={unmarked.length}>
            <StudentList ids={unmarked} />
            <ListButton isMain onPress={() => onMark('missing')}>
              {LABELS.markMissing}
            </ListButton>
            <ListButton onPress={() => onMark('excused')}>{LABELS.markExcused}</ListButton>
          </Section>
        </Column>
      )}
      {gone.length > 0 && (
        <Column>
          <Section title={MISSING_OR_EXCUSED} count={gone.length}>
            <StudentList ids={gone} beside={id => (missing.includes(id) ? <Missing /> : <Excused />)} />
          </Section>
        </Column>
      )}
    </Columns>
  );
}
