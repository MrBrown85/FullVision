import type { ReactNode } from 'react';
import { Fragment } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { takesRevisions } from '../../../data-api/waiting.ts';
import { Excused, Late, Missing } from '../../../ui/StatusMark.tsx';
import type { KeyEntry } from '../model/key.ts';
import { keyEntries } from '../model/key.ts';
import { LABELS } from '../model/labels.ts';
import css from './Key.module.css';
import { Asked, Photos, Revising, Separate, ToGrade } from './marks.tsx';

const swatch = (level: number) => <span className={css['swatch']} data-level={level} />;

const MARKS: Readonly<Record<KeyEntry['mark'], ReactNode>> = {
  level1: swatch(1),
  level2: swatch(2),
  level3: swatch(3),
  level4: swatch(4),
  missing: <Missing />,
  excused: <Excused />,
  late: <Late />,
  separate: <Separate />,
  none: <span className={css['dash']}>—</span>,
  draft: <span className={css['draft']} />,
  toGrade: <ToGrade />,
  photos: <Photos />,
  revising: <Revising />,
  asked: <Asked />,
};

/** One line under the grid: what the colours and marks mean, and only the marks this class can have. */
export function Key(props: {
  readonly classId: ClassId;
  readonly assessments: readonly Assessment[];
  readonly waiting: Waiting;
}) {
  const hasRevisions = useDoor(() => takesRevisions(props.classId));
  return (
    <div className={css['key']} role="group" aria-label={LABELS.key}>
      {keyEntries(props.assessments, props.waiting, hasRevisions).map(({ mark, name }) => (
        <Fragment key={mark}>
          <span className={css['entry']} data-mark={mark}>
            {MARKS[mark]}
            {name}
          </span>
          {mark === 'level4' && <span className={css['gap']} />}
        </Fragment>
      ))}
    </div>
  );
}
