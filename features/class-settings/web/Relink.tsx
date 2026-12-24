import { useEffect, useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { ClassMap } from '../../../data-api/classMap.ts';
import { loadCurriculum, readCourse, readCurriculumState, readDropped } from '../../../data-api/curriculum.ts';
import { askForRemoved } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { LABELS } from '../model/labels.ts';
import type { Review } from '../model/relink.ts';
import { reviewCourses } from '../model/relink.ts';
import { droppedSaid } from '../model/relinkWords.ts';
import { CoursePicker, picksSaid } from './CoursePicker.tsx';
import parts from './Parts.module.css';

/** The courses it starts with: the class's own, and those that replace one the Ministry dropped when that is settled. */
const startWith = (courses: readonly string[]): readonly string[] => [
  ...new Set(
    courses.flatMap(key => {
      const dropped = readDropped(key);
      if (dropped) return dropped.isSettled ? dropped.successors : [];
      return readCourse(key) ? [key] : [];
    }),
  ),
];

/** Re-link Curriculum's first step: the BC courses this class teaches. */
export function Relink(props: {
  readonly of: ClassDetails;
  readonly map: ClassMap;
  readonly onReview: (review: Review) => void;
  readonly onBack: () => void;
}) {
  const { of, map, onReview, onBack } = props;
  const state = useDoor(readCurriculumState);
  useEffect(() => {
    loadCurriculum().catch(reportError);
  }, []);
  return (
    <Card title={map.courses.length ? LABELS.relink : LABELS.linkFirst}>
      {state === 'here' ? (
        <Pick of={of} map={map} onReview={onReview} onBack={onBack} />
      ) : (
        <>
          <p role="status">{state === 'failed' ? LABELS.noCurriculum : LABELS.loadingCurriculum}</p>
          <div>
            <button type="button" className={parts['outline']} onClick={onBack}>
              {LABELS.cancel}
            </button>
          </div>
        </>
      )}
    </Card>
  );
}

function Pick({ of, map, onReview, onBack }: Parameters<typeof Relink>[0]) {
  const [picked, setPicked] = useState(() => startWith(map.courses));
  const [grade, setGrade] = useState(() => String(readCourse(picked[0] ?? '')?.grade ?? (Number(of.grade) || 8)));
  const [isAsking, setIsAsking] = useState(false);
  const next = async () => {
    setIsAsking(true);
    // One removed on another device is offered back too. Without an answer the review goes on with what is known here.
    await askForRemoved(of.id).finally(() => setIsAsking(false));
    onReview(reviewCourses(of.id, picked));
  };
  return (
    <div className={parts['stack']}>
      {map.courses.map(key => {
        const dropped = readDropped(key);
        const names = dropped?.successors.map(each => readCourse(each)?.name ?? each) ?? [];
        return (
          dropped && (
            <p key={key} className={parts['notice']}>
              {droppedSaid(dropped.name, names, dropped.isSettled)}
            </p>
          )
        );
      })}
      <CoursePicker grade={grade} picked={picked} onGrade={setGrade} onPick={setPicked} />
      <div className={parts['between']}>
        <p role="status" className={parts['hint']}>
          {picksSaid(picked)}
        </p>
        <div className={parts['row']}>
          <button type="button" className={parts['outline']} onClick={onBack}>
            {LABELS.cancel}
          </button>
          <button
            type="button"
            className={parts['main']}
            disabled={!picked.length || isAsking}
            onClick={() => void next().catch(reportError)}
          >
            {LABELS.next}
          </button>
        </div>
      </div>
    </div>
  );
}
