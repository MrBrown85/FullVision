import type { ComponentProps, ReactNode, RefObject } from 'react';
import { useRef } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import type { View } from '../model/gridColumns.ts';
import { EDGE, NAMES } from '../model/gridSize.ts';
import { LABELS } from '../model/labels.ts';
import type { Step } from '../model/moves.ts';
import type { RowOrder } from '../model/rowOrder.ts';
import type { Show } from '../model/waiting.ts';
import { Corner } from './Corner.tsx';
import { EdgeHandle } from './EdgeHandle.tsx';
import css from './Grid.module.css';
import type { OnGrade, Results } from './gridContext.ts';
import { Menus } from './Menus.tsx';
import { OfferMessage } from './OfferMessage.tsx';
import { Sheet } from './Sheet.tsx';
import type { GridSheet } from './useChosen.ts';
import type { BackOn, Newest } from './useStaysInView.ts';
import { useComesBack, useShowsNew } from './useStaysInView.ts';
import { useGridKeys } from './useGridKeys.ts';
import type { Edge } from './useGridSizes.ts';
import { useMenus } from './useMenus.ts';
import type { Only, OnObserve } from './useNameMenu.ts';
import type { useOffer } from './useOffer.ts';

/** What either view is given. */
export interface ViewProps {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly assessments: readonly Assessment[];
  readonly waiting: Waiting;
  /** The kind of work Show's pointer rests on: everything else dims. */
  readonly preview: Show;
  readonly newest: Newest;
  readonly backOn: BackOn | null;
  readonly order: RowOrder;
  readonly onOrder: (order: RowOrder) => void;
  readonly studentPage: (studentId: StudentId) => string;
  readonly only: Only;
  readonly onObserve: OnObserve;
  readonly onGrade: OnGrade;
  readonly offer: ReturnType<typeof useOffer>;
  readonly results: Results;
  /** Today's Assignments, open on the work's form or its print box. */
  readonly workPage: (assessmentId: AssessmentId, opens: 'edit' | 'print') => string;
}

/** What a view hands the grid of its own. */
interface Props extends Pick<ComponentProps<typeof Sheet>, 'label' | 'Cell' | 'headingAt'> {
  readonly page: ViewProps;
  readonly view: View;
  readonly step: Step;
  readonly frame: RefObject<HTMLDivElement | null>;
  readonly names: Edge;
  readonly sheet: GridSheet;
  /** Its own choice, under Newest First. */
  readonly picker?: ReactNode;
  /** Its headings, given the columns to draw, the one the pointer is on, and the menu on a title. */
  readonly head: (
    columns: readonly number[],
    lit: number | null,
    menu: ReturnType<typeof useMenus>['title'],
  ) => ReactNode;
  readonly children?: ReactNode;
}

/** Either view: its sheet, which scrolls under the corner over the names, the names' edge, which drags, and the menus. */
export function Grid({ page, view, step, frame, names, sheet, picker, head, children, ...own }: Props) {
  const { offer, onGrade } = page;
  const box = useRef<HTMLDivElement>(null);
  const keys = useGridKeys(box, sheet, { view, step, offer, onGrade });
  useShowsNew(box, sheet, page.newest, own.headingAt ? sheet.titles : 0);
  useComesBack(page.backOn, keys.show);
  const menus = useMenus(sheet, keys, page);
  return (
    <div ref={frame} className={css['grid']} data-preview={page.preview}>
      <div className={css['corner']} style={{ width: names.size, height: sheet.titles + EDGE }}>
        <Corner order={page.order} onOrder={page.onOrder}>
          {picker}
        </Corner>
      </div>
      <Sheet
        {...sheet}
        {...own}
        waiting={page.waiting}
        studentPage={page.studentPage}
        box={box}
        keys={keys}
        head={(drawn, lit) => head(drawn, lit, menus.title)}
        menus={menus}
        results={page.results}
      />
      <Menus menus={menus} workPage={page.workPage} />
      <OfferMessage offer={offer} onBack={keys.show} />
      {children}
      <EdgeHandle
        {...names}
        {...NAMES}
        way="across"
        at={names.size}
        label={LABELS.namesWidth}
        tip={LABELS.namesWidthTip}
      />
    </div>
  );
}
