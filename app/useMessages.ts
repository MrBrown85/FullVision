import type { ClassId } from '../data-api/ids.ts';
import { useOffer } from '../features/gradebook/web/useOffer.ts';
import type { Telling } from '../features/grader/web/useTold.ts';
import { useTold } from '../features/grader/web/useTold.ts';

/** The Gradebook's message and the Grader's. A new one takes the place of the other. */
export function useMessages(classId: ClassId) {
  const told = useTold();
  const offer = useOffer(classId, told.drop);
  const tell: Telling['tell'] = one => {
    if (one) offer.drop();
    told.tell(one);
  };
  return { offer, telling: { ...told, tell } };
}
