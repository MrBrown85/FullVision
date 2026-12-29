// @ts-check
/* markup-marks.ts — the marks on the phone's Mark Up page as the teacher changes them: added, rubbed out, a note's words,
   Undo and Redo. Nothing here is saved: the page's marks are, once, when the teacher leaves it (markup.ts). */
import { MarkupDraw } from '../shared/markup-draw.ts';
import { MarkUp, MAX_MARKS, MAX_NOTE } from './markup-state.ts';
import { COLORS, drawChrome, drawPage, TOOLS } from './markup-view.ts';

export function change(s: MkState, next: MkMark[]) {
  s.undo.push(s.marks);
  if (s.undo.length > 100) s.undo.shift();
  s.redo = [];
  s.marks = next;
  s.dirty = true;
  s.msg = '';
}

export function add(s: MkState, mark: MkMark): boolean {
  if (s.marks.length >= MAX_MARKS) {
    s.msg = 'A page can have ' + MAX_MARKS + ' marks at most.';
    drawChrome();
    return false;
  }
  mark.id = crypto.randomUUID();
  change(s, s.marks.concat([mark]));
  drawPage();
  drawChrome();
  return true;
}

function step(from: 'undo' | 'redo', to: 'undo' | 'redo') {
  const s = MarkUp.s;
  const marks = s?.[from].pop();
  if (!s || !marks) return;
  s[to].push(s.marks);
  s.marks = marks;
  s.dirty = true;
  drawPage();
  drawChrome();
}
export const undo = () => step('undo', 'redo');
export const redo = () => step('redo', 'undo');

/** The pen's and highlighter's colour. */
export function setColor(color: string) {
  if (!MarkUp.s || !Object.hasOwn(COLORS, color)) return;
  MarkUp.s.color = color;
  drawChrome();
}

export function setTool(tool: string) {
  if (!MarkUp.s || !Object.hasOwn(TOOLS, tool)) return;
  MarkUp.s.tool = tool;
  MarkUp.s.editing = null;
  drawChrome();
}

export function saveNote(words: string): boolean {
  const s = MarkUp.s;
  if (!s || !s.editing) return false;
  const { id, x, y } = s.editing;
  const text = words.trim().slice(0, MAX_NOTE);
  s.editing = null;
  if (!text) {
    drawChrome();
    return false;
  }
  if (!id) return add(s, { type: 'note', x, y, text });
  change(
    s,
    s.marks.map(m => (m.id === id ? { ...m, text } : m)),
  );
  drawPage();
  drawChrome();
  return true;
}

/** The marks a point touches, top first, within `reach` (a fraction of the page's width): the desktop's hit test, asked
    again without each mark it finds. Answers their ids. */
export function hitTest(marks: MkMark[], [x, y]: number[], reach: number, ratio: number): string[] {
  const out: string[] = [];
  for (;;) {
    const left = marks.filter(m => !out.includes(m.id as string));
    const id = MarkupDraw.hitTest({ v: 1, marks: left }, { x, y }, ratio, reach);
    if (!id) return out;
    out.push(id);
  }
}
