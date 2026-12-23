import { useState } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { useClassResults } from '../features/class-results/web/useClassResults.tsx';
import { blanksWords } from '../features/gradebook/model/titleMenu.ts';
import { Gradebook } from '../features/gradebook/web/Gradebook.tsx';
import { useOffer } from '../features/gradebook/web/useOffer.ts';
import type { ShownWork } from '../features/grades-print/model/choices.ts';
import { PrintGrades } from '../features/grades-print/web/PrintGrades.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Gradebook of the open class. Another class starts it afresh: its own search, filters and order. */
export function GradebookPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Gradebook');
  return classId && <ClassGradebook key={classId} classId={classId} />;
}

/** The Gradebook, with Class Results beside it, and Add Observation and Print Grades over both. */
function ClassGradebook({ classId }: { readonly classId: ClassId }) {
  const { box, observe } = useAddObservation(classId, todayAt('/observations/starters'));
  const offer = useOffer(classId);
  const [printing, setPrinting] = useState<{ readonly shown: ShownWork } | null>(null);
  const { panel, openOn, toggle } = useClassResults({
    classId,
    ways: {
      studentPage: id => todayAt('/student', { id, course: classId }),
      editPage: edit => todayAt('/assignments', { course: classId, edit }),
      observationsPage: todayAt('/observations', { course: classId }),
    },
    observe: (students, assessment, opener) =>
      observe({ students, assessment, canChange: true }, () => opener.focus({ preventScroll: true })),
    onMarked: (count, status) => offer.tell(blanksWords(count, status)),
  });
  return (
    <>
      <Gradebook
        classId={classId}
        todayAt={todayAt}
        onObserve={(student, assessment, onClosed) => observe({ students: [student], assessment }, onClosed)}
        offer={offer}
        results={{ openOn, toggle }}
        onPrint={shown => setPrinting({ shown })}
      />
      {panel}
      {box}
      {printing && <PrintGrades classId={classId} shown={printing.shown} onClose={() => setPrinting(null)} />}
    </>
  );
}
