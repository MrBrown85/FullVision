// The colours a competency, a folder, a course or a module can have.
import './layer.ts';
import { SUBJECT_COLOURS, _AVATAR_COLORS } from '../shared/constants.ts';
import { kept } from './changes.ts';
import { MODULE_COLOURS } from '../shared/module-colours.ts';
import { textOf } from './check.ts';
import { cssColor } from '../shared/data-utilities.ts';

/** The colours offered for a competency, a folder or a course. */
export const readMapColours = (): readonly string[] => [
  ...new Set([...Object.values(SUBJECT_COLOURS), ..._AVATAR_COLORS].map(colour => colour.toLowerCase())),
];

/** What a module can be coloured. */
export const readModuleColours = kept((): readonly string[] => MODULE_COLOURS.map(colour => textOf(cssColor(colour))));

/** "#rrggbb", from what was typed: with or without its #, or the short "#abc". Null for anything else. */
export function hexColour(typed: string): string | null {
  const hex = typed.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${hex.replaceAll(/./g, '$&$&')}`;
  return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : null;
}

/** What a module nobody gave a colour is drawn in. */
export const FIRST_COLOUR = MODULE_COLOURS[0];
