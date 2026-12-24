import type { PointerEvent } from 'react';
import { useState } from 'react';
import type { MarkId, PageId } from '../../../../data-api/ids.ts';
import { toMarkId, toPageId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { InkLine, PageMark, PagePoint } from '../../../../data-api/pageMarks.ts';
import { readLines, settled } from '../../../../data-api/pageMarks.ts';
import type { MarkTool } from '../../model/markUp.ts';
import { lineFrom, lineTo, markUnder, noteAt, placeOn, signAt, without } from '../../model/markUp.ts';
import { useMarked } from './useMarked.ts';
import type { Tools } from './useTools.ts';

/** A note not saved yet. */
export interface NewNote {
  readonly page: PageId;
  readonly at: PagePoint;
}

/** What a press has begun: a line, or the marks the Eraser has gone over. */
interface Stroke {
  readonly page: PageId;
  readonly line: InkLine | null;
  readonly erased: readonly MarkId[];
}

/** A page under the pointer. */
interface Pressed {
  readonly page: PageId;
  readonly at: PagePoint;
  /** Its height over its width. */
  readonly tall: number;
  readonly picture: HTMLImageElement | null;
}

const newId = (): MarkId => toMarkId(crypto.randomUUID());

function pressed(sheet: HTMLElement | null, { clientX, clientY }: PointerEvent): Pressed | null {
  if (!sheet) return null;
  const { left, top, width, height } = sheet.getBoundingClientRect();
  const box = {
    middle: { x: left + width / 2, y: top + height / 2 },
    width: sheet.offsetWidth,
    height: sheet.offsetHeight,
  };
  const at = placeOn(box, { x: clientX, y: clientY }, Number(sheet.dataset['turn']));
  const { page } = sheet.dataset;
  return page ? { page: toPageId(page), at, tall: box.height / box.width, picture: sheet.querySelector('img') } : null;
}

type Marks = Pick<ReturnType<typeof useMarked>, 'marksOf' | 'put'>;

/** What a press with this tool begins. Null where it is done at once. */
function begin({ tool, ink }: Tools, { page, at, tall, picture }: Pressed, { marksOf, put }: Marks): Stroke | null {
  const begun = { page, line: null, erased: [] };
  if (tool === 'pen' || tool === 'highlight') {
    if (tool === 'highlight' && picture) readLines(picture);
    return { ...begun, line: lineFrom(tool, ink, newId(), at) };
  }
  if (tool === 'eraser') {
    const under = markUnder(marksOf(page), at, tall);
    return { ...begun, erased: under ? [under] : [] };
  }
  if (tool === 'tick' || tool === 'cross') put(page, [...marksOf(page), signAt(tool, ink, newId(), at)]);
  return null;
}

/** The stroke, on to here. */
function goOn(stroke: Stroke, { at, tall }: Pressed, marks: readonly PageMark[]): Stroke {
  if (stroke.line) return { ...stroke, line: lineTo(stroke.line, at) };
  const under = markUnder(without(marks, stroke.erased), at, tall);
  return under ? { ...stroke, erased: [...stroke.erased, under] } : stroke;
}

const sheetAt = ({ target }: PointerEvent): HTMLElement | null =>
  target instanceof Element && !target.closest('[data-own-press], button')
    ? target.closest<HTMLElement>('[data-page]')
    : null;
const sheetOf = (pane: HTMLElement, page: PageId): HTMLElement | null =>
  pane.querySelector<HTMLElement>(`[data-page="${CSS.escape(page)}"]`);

/** What the pointer draws, or rubs out, on the pages. Saved as it is let go. */
function useStroke(tools: Tools, marks: Marks, onNote: (note: NewNote) => void) {
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const { marksOf, put } = marks;
  return {
    stroke,
    onDown: (event: PointerEvent<HTMLElement>) => {
      const at = tools.isDown && event.button === 0 ? pressed(sheetAt(event), event) : null;
      if (!at || tools.tool === 'hand') return;
      event.preventDefault();
      if (tools.tool === 'note') {
        onNote({ page: at.page, at: at.at });
        return;
      }
      const begun = begin(tools, at, marks);
      setStroke(begun);
      if (begun) event.currentTarget.setPointerCapture(event.pointerId);
    },
    onMove: (event: PointerEvent<HTMLElement>) => {
      const at = stroke && pressed(sheetOf(event.currentTarget, stroke.page), event);
      if (at) setStroke(goOn(stroke, at, marksOf(stroke.page)));
    },
    onUp: ({ currentTarget }: PointerEvent<HTMLElement>) => {
      if (!stroke) return;
      setStroke(null);
      const { page, line, erased } = stroke;
      const picture = sheetOf(currentTarget, page)?.querySelector('img');
      if (line) put(page, [...marksOf(page), picture ? settled(line, picture) : line]);
      else if (erased.length) put(page, without(marksOf(page), erased));
    },
    /** The browser took the pointer, or the Hand did: what was begun is dropped. */
    onCancel: () => setStroke(null),
  };
}

/** Marks on the pages: what the tool in hand does where it is pressed. */
export function useMarking(cell: Cell, tools: Tools) {
  const { isDown } = tools;
  const { marksOf, put, ...kept } = useMarked(cell, isDown);
  const [note, setNote] = useState<NewNote | null>(null);
  const { stroke, ...pointer } = useStroke(tools, { marksOf, put }, setNote);
  return {
    ...kept,
    pointer,
    tools,
    /** Another tool drops the note being written. */
    pick: (tool: MarkTool) => {
      setNote(null);
      tools.pick(tool);
    },
    note: isDown && tools.tool === 'note' ? note : null,
    /** With the line being drawn, and without what the Eraser has gone over. */
    marksOf: (page: PageId): readonly PageMark[] => {
      const marks = marksOf(page);
      if (stroke?.page !== page) return marks;
      return stroke.line ? [...marks, stroke.line] : without(marks, stroke.erased);
    },
    remove: (page: PageId, id: MarkId) => put(page, without(marksOf(page), [id])),
    dropNote: () => setNote(null),
    /** Answers whether there was one to save. */
    saveNote: (typed: string): boolean => {
      const made = note && noteAt(newId(), note.at, typed);
      if (!note || !made) return false;
      put(note.page, [...marksOf(note.page), made]);
      setNote(null);
      return true;
    },
  };
}

export type Marking = ReturnType<typeof useMarking>;
