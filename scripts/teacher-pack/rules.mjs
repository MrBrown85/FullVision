// The page rules (features/*/model) the Mac and iPad app asks for by name: FullVisionRules, beside the door (door.mjs).
// They are the web page's own, so a screen in Swift shows the rows, the columns and the words the web shows. Every value
// here is plain, so it crosses as JSON.
import { sizesOf, titleAt } from '../../features/gradebook/model/gridSize.ts';
import { stepped } from '../../features/gradebook/model/moves.ts';
import { firstChoices, readSheet } from '../../features/gradebook/model/sheet.ts';

globalThis.FullVisionRules = { firstChoices, readSheet, sizesOf, stepped, titleAt };
