// The class New Assessment just made one in, until its Gradebook has opened with the new column in view.
import type { ClassId } from '../data-api/ids.ts';

let madeIn: ClassId | null = null;

export const noteMade = (classId: ClassId | null): void => {
  madeIn = classId;
};

export const wasJustMade = (classId: ClassId): boolean => madeIn === classId;
