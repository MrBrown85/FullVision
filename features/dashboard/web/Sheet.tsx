import { useEffect, useReducer, useRef, useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { WorkSheet as SheetSays } from '../../../data-api/inbox.ts';
import { letGo, openPicture } from '../../../data-api/studentWork.ts';
import { useRest } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Sheet.module.css';

interface Props {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly says: SheetSays;
  /** Whose work it is, for work with no picture. */
  readonly name: string;
  readonly isQuiz?: boolean;
}

/** The face of one piece of work: its first page, or what stands in for one. */
export function Sheet(props: Props) {
  const { says, name, isQuiz } = props;
  if (isQuiz) return <QuizSheet />;
  if (says.kind === 'page') return <Page {...props} />;
  if (says.kind === 'recording') return <Recording />;
  if (says.kind === 'none') return <span className={css['lines']} />;
  return (
    <span className={css['paper']}>
      <b>{name}</b>
      {LABELS.onPaper}
    </span>
  );
}

/** Its picture is asked for once it is near the part of the list in view, small first and then whole. One that can't be
 * had leaves the sheet white, and is asked for again when something next changes. */
function Page({ classId, assessmentId, says: { studentId, pageId } }: Props) {
  const sheet = useRef<HTMLSpanElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    if (!sheet.current) return undefined;
    const look = new IntersectionObserver(([seen]) => seen?.isIntersecting && setIsNear(true), {
      rootMargin: '0px 400px',
    });
    look.observe(sheet.current);
    return () => look.disconnect();
  }, []);
  const hasMissed = useRef(false);
  const [tries, again] = useReducer((count: number) => count + 1, 0);
  const rest = useRest();
  useEffect(() => {
    if (hasMissed.current) again();
    hasMissed.current = false;
  }, [rest]);
  useEffect(() => {
    if (!isNear || !pageId) return undefined;
    let isHere = true;
    const held: string[] = [];
    const show = async (size: 'thumb' | 'page') => {
      const opened = await openPicture({ classId, studentId, assessmentId }, pageId, size);
      if (!opened) return;
      held.push(opened);
      if (isHere) setAddress(opened);
      else letGo(opened);
    };
    show('thumb')
      .then(() => (isHere ? show('page') : undefined))
      .catch(reportError)
      .finally(() => {
        if (isHere) hasMissed.current = held.length === 0;
      });
    return () => {
      isHere = false;
      held.forEach(letGo);
    };
  }, [classId, studentId, assessmentId, pageId, isNear, tries]);
  return (
    <span ref={sheet} className={css['page']}>
      {address && <img src={address} alt="" draggable={false} />}
    </span>
  );
}

const HEIGHTS = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 75, 40, 85, 60, 30, 65, 45, 25];

const Recording = () => (
  <span className={css['recording']}>
    <span className={css['play']} />
    <span className={css['wave']}>
      {HEIGHTS.map((height, i) => (
        <span key={i} style={{ height: `${height}%` }} />
      ))}
    </span>
  </span>
);

const MARKS = [
  { is: 'right', width: 78 },
  { is: 'right', width: 56 },
  { is: 'wrong', width: 70 },
  { is: 'waiting', width: 62 },
] as const;

const QuizSheet = () => (
  <span className={css['quiz']}>
    {MARKS.map(({ is, width }) => (
      <span key={width} data-is={is}>
        <Icon name={is === 'right' ? 'check' : is === 'wrong' ? 'clear' : 'help'} />
        <i style={{ width: `${width}%` }} />
      </span>
    ))}
  </span>
);
