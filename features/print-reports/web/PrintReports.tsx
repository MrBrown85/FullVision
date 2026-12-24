import { useRef, useState } from 'react';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { StudentId } from '../../../data-api/ids.ts';
import { fitLine } from '../model/fit.ts';
import { WORDS } from '../model/labels.ts';
import { CanvasHead } from './CanvasHead.tsx';
import { Everyone, OneStudent, Pane } from './Pages.tsx';
import css from './PrintReports.module.css';
import type { PrintReportsPage } from './usePrintReports.ts';
import { useZoom } from './useZoom.ts';

/** Print Reports: the class's reports as they will print, with the panel of parts beside them. */
export function PrintReports({ page }: { readonly page: PrintReportsPage }) {
  const { view, shown, told } = page;
  const pane = useRef<HTMLDivElement>(null);
  const [isHidden, setIsHidden] = useState(false);
  const one = shown && page.filled.get(shown.id);
  const zoom = useZoom(pane, view, page.paper, one?.sides.length ?? 2);
  const nameOf = (id: StudentId) => page.students.find(each => each.id === id)?.name ?? '';
  const fits = [...page.filled.values()].map(({ fit }) => fit);
  const step = (by: 1 | -1) => {
    const to = by > 0 ? page.next : page.previous;
    if (to) page.show(to);
  };
  return (
    <div className={css['page']}>
      <div className={css['canvas']}>
        <CanvasHead
          page={page}
          line={fitLine(fits, page.students.length, view === 'one' ? shown : null, nameOf)}
          copyPaper=""
          {...zoom}
          onView={page.setView}
          onStep={step}
          isHidden={isHidden}
          onHide={() => setIsHidden(!isHidden)}
        />
        <Pane at={pane}>
          {!page.picked.length ? (
            <p className={css['nothing']}>{WORDS.nobody}</p>
          ) : view === 'all' ? (
            <Everyone page={page} scale={zoom.scale} isWholeClass={zoom.zoom === 'class'} />
          ) : (
            one && <OneStudent page={page} of={one} scale={zoom.scale} across={zoom.across} />
          )}
        </Pane>
      </div>
      {told && <UndoMessage key={told.key} words={told.words} onUndo={told.undo} onGone={page.forget} />}
    </div>
  );
}
