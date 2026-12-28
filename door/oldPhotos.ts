// The classes whose photos will soon be deleted. The new database deletes none by itself, so there are never any.
import type { OldPhotos } from '../data-api/oldPhotos.ts';
import type { ClassId } from './ids.ts';

export type * from '../data-api/oldPhotos.ts';

export const readOldPhotos = (_open: ClassId): readonly OldPhotos[] => [];
export const lookForOldPhotos = (): Promise<void> => Promise.resolve();
