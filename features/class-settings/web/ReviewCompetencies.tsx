import type { ReactNode } from 'react';
import { readClassMap } from '../../../data-api/classMap.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readCourse } from '../../../data-api/curriculum.ts';
import { saveMap } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { Review } from '../model/relink.ts';
import { changesOf, reviewCourses } from '../model/relink.ts';
import { askApply, canApply, reviewSaid } from '../model/relinkWords.ts';
import parts from './Parts.module.css';
import css from './Review.module.css';
import { Added, Changed, OnlyMine, Replaced } from './ReviewRows.tsx';

interface Props {
  readonly review: Review;
  readonly ask: Ask;
  readonly onChange: (review: Review) => void;
  readonly onDone: () => void;
}

/** What Re-link, or a file, would change. Nothing is until Apply Changes. */
export function ReviewCompetencies({ review, ask, onChange, onDone }: Props) {
  const { classId, courses, fileName, over } = review;
  const now = useDoor(() => readClassMap(classId));
  // Another device changed the class: what was matched may be gone, so it is matched again.
  if (now !== over && courses) onChange(reviewCourses(classId, courses));
  const apply = async () => {
    const question = askApply(classId, readClassState(classId), review);
    if (question && !(await ask({ ...question, message: question.words.join('\n') }))) return;
    saveMap(classId, changesOf(review));
    onDone();
  };
  const title = courses ? (over.courses.length ? LABELS.relink : LABELS.linkFirst) : LABELS.importTitle;
  const from = courses ? courses.map(key => readCourse(key)?.name ?? key).join(', ') : fileName;
  return (
    <div className={parts['stack']}>
      <div>
        <button type="button" className={parts['link']} onClick={onDone}>
          {LABELS.backToCompetencies}
        </button>
      </div>
      <Card title={`${title}: ${LABELS.reviewChanges}`}>
        <p className={parts['hint']}>
          {from}. {LABELS.aboutReview}
        </p>
      </Card>
      <Replaced review={review} onChange={onChange} />
      <Added review={review} onChange={onChange} />
      <Changed review={review} onChange={onChange} />
      <OnlyMine review={review} onChange={onChange} />
      <Same review={review} />
      <div className={css['foot']}>
        <p role="status">{reviewSaid(review)}</p>
        <div className={parts['row']}>
          <button type="button" className={parts['outline']} onClick={onDone}>
            {LABELS.cancel}
          </button>
          <button
            type="button"
            className={parts['main']}
            disabled={!canApply(review)}
            onClick={() => void apply().catch(reportError)}
          >
            {LABELS.applyChanges}
          </button>
        </div>
      </div>
    </div>
  );
}

function Same({ review }: { readonly review: Review }): ReactNode {
  const { same, courses } = review;
  if (!same.length) return null;
  return (
    <Card>
      <details>
        <summary>
          {courses ? LABELS.matchCurriculum : LABELS.matchFile} ({same.length})
        </summary>
        <ul>
          {same.map(({ id, code, name }) => (
            <li key={id}>
              {code} {name}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}
