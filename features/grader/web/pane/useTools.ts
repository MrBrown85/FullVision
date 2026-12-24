import { useState } from 'react';
import type { Ink } from '../../../../data-api/pageMarks.ts';
import type { MarkTool } from '../../model/markUp.ts';

/** Mark Up's tools: whether they are down, and which is in hand. They stay so from one student with pages to the next. */
export function useTools() {
  const [{ isDown, tool, ink }, setTools] = useState<{ isDown: boolean; tool: MarkTool; ink: Ink }>({
    isDown: false,
    tool: 'pen',
    ink: 'red',
  });
  return {
    isDown,
    tool,
    ink,
    /** They come down on a red Pen. */
    toggle: () => setTools({ isDown: !isDown, tool: 'pen', ink: 'red' }),
    close: () => setTools(was => ({ ...was, isDown: false })),
    pick: (picked: MarkTool) => setTools(was => ({ ...was, tool: picked })),
    pickInk: (picked: Ink) => setTools(was => ({ ...was, ink: picked })),
  };
}

export type Tools = ReturnType<typeof useTools>;
