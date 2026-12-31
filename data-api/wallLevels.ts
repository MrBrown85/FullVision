// The four levels the wall of work is sorted under.
import './layer.ts';
import { textOf } from './check.ts';
import { scoreLevelText } from '../shared/constants.ts';

/** The four levels' names, the highest first. */
export const WALL_LEVELS: readonly { readonly level: number; readonly name: string }[] = [4, 3, 2, 1].map(level => ({
  level,
  name: textOf(scoreLevelText(level, 0)),
}));
