import { useEffect, useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { printName, readCategories } from '../../../data-api/assessments.ts';
import { readBenchmark } from '../../../data-api/benchmark.ts';
import { readCourseShare } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { subtitle, titleOf } from '../model/heading.ts';
import { LABELS } from '../model/labels.ts';
import css from './Header.module.css';
import { useResults } from './resultsContext.ts';

/** What the work is, the ways to its details and its print box, and ×. The title takes the keyboard as the panel opens. */
export function Header(props: {
  readonly id: string;
  readonly assessment: Assessment;
  readonly editPage: string;
  readonly printPage: string;
  readonly onGrade: (opener: HTMLElement) => void;
  readonly onClose: () => void;
}) {
  const { assessment } = props;
  const { classId } = useResults();
  const title = useRef<HTMLHeadingElement>(null);
  const categories = useDoor(() => readCategories(classId));
  const share = useDoor(() => readCourseShare(classId, assessment.id));
  const window = useDoor(() =>
    assessment.scoring === 'dibels' ? (readBenchmark(classId, assessment.id).latest?.name ?? null) : null,
  );
  const category = categories.find(({ id }) => id === assessment.categoryId)?.name ?? '';
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <header className={css['header']}>
      <div className={css['top']}>
        <div className={css['words']}>
          <h2 ref={title} id={props.id} tabIndex={-1} className={css['title']}>
            {titleOf(assessment)}
          </h2>
          <p className={css['about']}>{subtitle({ assessment, category, share, window })}</p>
        </div>
        <CloseButton label={LABELS.close} onClose={props.onClose} />
      </div>
      <div className={css['ways']}>
        <button type="button" className={css['grade']} onClick={({ currentTarget }) => props.onGrade(currentTarget)}>
          Grade This Assessment
        </button>
        <a className={css['way']} href={props.editPage}>
          {LABELS.edit}
        </a>
        {printName(assessment.scoring) && (
          <a className={css['way']} href={props.printPage}>
            {printName(assessment.scoring)}
          </a>
        )}
      </div>
    </header>
  );
}
