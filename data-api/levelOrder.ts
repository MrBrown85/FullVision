// The four levels in the class's own order.
import type { ClassId } from './ids.ts';
import './layer.ts';
import { levelOrderFor } from '../shared/constants.ts';

export const levelOrder = (classId: ClassId): readonly number[] => levelOrderFor(classId);
