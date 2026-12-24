import { useNavigate } from '@tanstack/react-router';
import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Observations } from '../features/observations/web/Observations.tsx';
import { STARTERS_PAGE } from './pages.ts';
import { useAskedOnce } from './useAskedOnce.ts';
import { usePicking } from './usePicked.tsx';
import { useTitle } from './useTitle.ts';

/** The Observations of the open class. Another class starts it afresh: no search, no filter, nobody picked, and every
    private note hidden again. */
export function ObservationsPage() {
  const classId = useDoor(openClassId);
  const { isOpening, asks } = useAskedOnce('/observations');
  useTitle('FullVision — Observations');
  if (isOpening) return null;
  return classId && <ClassObservations key={classId} classId={classId} asks={asks} />;
}

function ClassObservations({ classId, asks }: { readonly classId: ClassId; readonly asks: URLSearchParams | null }) {
  const { picked, pressed, setPicked, press } = usePicking(classId);
  const navigate = useNavigate();
  const named = asks?.get('student') ?? '';
  const student = useDoor(() => readStudents(classId, 'lastName').find(({ id }) => id === named));
  /** A link that names a student does what a press on the name does, once the class is here. */
  const pick = useEffectEvent(() => student && press([student.id], false));
  const isHere = student !== undefined;
  useEffect(() => {
    if (isHere) pick();
  }, [isHere, asks]);
  return (
    <Observations
      classId={classId}
      students={picked}
      onStudents={setPicked}
      pressed={pressed}
      asked={asks?.get('ob') ?? null}
      onEditStarters={() => void navigate({ to: STARTERS_PAGE }).catch(reportError)}
    />
  );
}
