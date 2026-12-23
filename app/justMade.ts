// What New Assessment just made, until its Gradebook has opened with the new column in view.
import type { AssessmentId } from '../data-api/ids.ts';

let made: AssessmentId | null = null;

export const noteMade = (id: AssessmentId | null): void => {
  made = id;
};

export const justMade = (): AssessmentId | null => made;
