import { useState } from 'react';
import type { PageId } from '../../../../data-api/ids.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { WorkView } from '../../../../data-api/workView.ts';
import { keepWorkView, readWorkView } from '../../../../data-api/workView.ts';
import { turned, zoomNow } from '../../model/view.ts';

/** How the work is shown while the Grader is open: the fit and zoom kept on this device, a page opened from Side by Side,
    which is not kept, and each page's turn, which goes when the Grader closes. */
export function useLook() {
  const kept = useDoor(readWorkView);
  const [opened, setOpened] = useState<Pick<WorkView, 'fit' | 'zoom'> | null>(null);
  const [turns, setTurns] = useState<Readonly<Record<PageId, number>>>({});
  const view = { ...kept, zoom: zoomNow(kept.zoom), ...opened };
  return {
    view,
    turnOf: (id: PageId): number => turns[id] ?? 0,
    turn: (id: PageId) => setTurns({ ...turns, [id]: turned(turns[id] ?? 0) }),
    startOver: () => {
      setOpened(null);
      setTurns({});
    },
    /** Fit Width, for now. */
    openWide: (zoom = 100) => setOpened({ fit: 'width', zoom }),
    change: (changed: Partial<WorkView>) => {
      keepWorkView(changed);
      if (changed.fit) setOpened(null);
      else if (changed.zoom && opened) setOpened({ ...opened, zoom: changed.zoom });
    },
  };
}

export type Look = ReturnType<typeof useLook>;
