import { useEffect, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { WorkCopy } from '../../../data-api/copies.ts';
import { findCopies } from '../../../data-api/copies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import type { TrendPoint } from '../../../data-api/results.ts';
import { readClassFigure, readTrend } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import { classLines } from '../model/others.ts';
import { dayWords, TREND, trendLabel, trendPlaces, trendWords } from '../model/trend.ts';
import css from './Compare.module.css';
import { useResults } from './resultsContext.ts';
import { Track } from './Section.tsx';

/** The same work in the other classes it was copied to. None until they are found, or when they can't be. */
function useCopies(classId: ClassId, assessmentId: AssessmentId): readonly WorkCopy[] {
  const [copies, setCopies] = useState<readonly WorkCopy[]>([]);
  useEffect(() => {
    let isGone = false;
    findCopies(classId, assessmentId)
      .then(found => isGone || setCopies(found))
      .catch(() => undefined); // Offline, the row is left out.
    return () => {
      isGone = true;
    };
  }, [classId, assessmentId]);
  return copies;
}

/** This average beside the others it can be fairly read against: the same work elsewhere, and the category's last few. */
export function Compare({ assessment }: { readonly assessment: Assessment }) {
  const { classId } = useResults();
  const copies = useCopies(classId, assessment.id);
  const own = { classId, assessmentId: assessment.id, className: '' };
  const hasOthers = useDoor(
    () => classLines(own, copies, copy => readClassFigure(copy.classId, copy.assessmentId)).length > 0,
  );
  const trend = useDoor(() => readTrend(classId, assessment.id));
  const category = useDoor(() => readCategories(classId)).find(({ id }) => id === assessment.categoryId);
  if (!hasOthers && !trend.length) return null;
  return (
    <div className={css['compare']}>
      {hasOthers && <OtherClasses copies={copies} />}
      {trend.length > 0 && <Earlier label={trendLabel(category?.name ?? '')} points={trend} />}
    </div>
  );
}

function OtherClasses({ copies }: { readonly copies: readonly WorkCopy[] }) {
  const { classId, assessmentId } = useResults();
  return (
    <div className={css['part']}>
      <span className={css['label']}>{LABELS.otherClasses}</span>
      <ClassLine classId={classId} assessmentId={assessmentId} className={LABELS.thisClass} isThis />
      {copies.map(copy => (
        <ClassLine key={copy.classId} {...copy} />
      ))}
    </div>
  );
}

function ClassLine({ classId, assessmentId, className, isThis }: WorkCopy & { readonly isThis?: boolean }) {
  const { text, fill } = useDoor(() => readClassFigure(classId, assessmentId));
  if (!text) return null;
  return (
    <div className={css['class']}>
      {isThis ? (
        <b className={css['name']}>{className}</b>
      ) : (
        <button type="button" className={css['name']} onClick={() => void openClass(classId).catch(reportError)}>
          {className}
        </button>
      )}
      <Track fill={fill} />
      <b>{text}</b>
    </div>
  );
}

function Earlier({ label, points }: { readonly label: string; readonly points: readonly TrendPoint[] }) {
  const places = trendPlaces(points);
  return (
    <div className={css['part']}>
      <span className={css['label']}>{label}</span>
      <div className={css['trend']}>
        <svg
          width="100%"
          height={TREND.height}
          viewBox={`0 0 ${TREND.width} ${TREND.height}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={trendWords(label, points)}
        >
          <polyline points={places.map(({ x, y }) => `${x},${y}`).join(' ')} />
        </svg>
        <div className={css['points']}>
          {points.map(({ title, day, text, isThis }, at) => (
            // Two pieces can have the same title.
            <span key={`${title} ${at}`} title={title}>
              <i className={css['dot']} data-this={isThis || undefined} style={{ top: places[at]?.y }} />
              {dayWords({ day, isThis })}
              <b>{text}</b>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
