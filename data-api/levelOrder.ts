// The four levels in the class's own order.
import type { ClassId } from './ids.ts';
import { levelsInOrder } from './results.ts';

export const levelOrder = (classId: ClassId): readonly number[] => levelsInOrder(classId).map(({ level }) => level);
