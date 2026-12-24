// What New Assessment just made, until its Gradebook has opened with the new column in view.
import { useEffect, useState } from 'react';
import type { AssessmentId } from '../data-api/ids.ts';
import type { Newest } from '../features/gradebook/web/useStaysInView.ts';

let made: AssessmentId | null = null;

export const noteMade = (id: AssessmentId | null): void => {
  made = id;
};

const justMade = (): AssessmentId | null => made;

/** The column just made, for the Gradebook that opens after it. */
export function useNewest(): Newest {
  const [id, setId] = useState(justMade);
  useEffect(() => noteMade(null), []);
  return { id, onShown: () => setId(null) };
}
