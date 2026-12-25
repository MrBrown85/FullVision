import type { ReactNode, RefObject } from 'react';
import { badgeOf, sideName } from '../model/fit.ts';
import { sideHeight, WIDTH } from '../model/sides.ts';
import type { FrameOfPart } from './ReportSheets.tsx';
import { Side } from './ReportSheets.tsx';
import css from './Pages.module.css';
import type { Filled, PrintReportsPage } from './usePrintReports.ts';

interface Shown {
  readonly page: PrintReportsPage;
  readonly scale: number;
  /** How many sides stand in a row. */
  readonly across: number;
}

/** One side at the scale shown. It is laid out at its own size and only drawn smaller, so nothing on it moves. */
const Slot = (props: {
  readonly page: PrintReportsPage;
  readonly scale: number;
  readonly isOver?: boolean;
  readonly children: ReactNode;
}) => (
  <div
    className={css['slot']}
    data-slot
    data-over={props.isOver || undefined}
    style={{ width: WIDTH * props.scale, height: sideHeight(props.page.paper) * props.scale }}
  >
    <div className={css['paper']} style={{ transform: `scale(${props.scale})`, '--zoom': props.scale || 1 }}>
      {props.children}
    </div>
  </div>
);

const isOver = ({ sides }: Filled, at: number) =>
  at > 1 || [...(sides[at]?.pieces ?? []), ...(sides[at]?.right ?? [])].some(({ isTooLong }) => isTooLong);

/** One Student: every side of their report, each with its name over it. */
export function OneStudent(
  props: Shown & {
    readonly of: Filled;
    /** A new zoom glides there. A pinch is already moving. */
    readonly glides: boolean;
    readonly Frame?: FrameOfPart;
  },
) {
  const { page, of, scale, across, Frame } = props;
  return (
    <div
      className={css['grid']}
      data-glides={props.glides || undefined}
      style={{ gridTemplateColumns: `repeat(${across}, max-content)` }}
    >
      {of.sides.map((_, at) => (
        <div key={at}>
          <p className={css['name']}>{sideName(of.sides, at)}</p>
          <Slot page={page} scale={scale}>
            <Side {...of} at={at} size={page.paper} {...(Frame && { Frame })} />
          </Slot>
        </div>
      ))}
    </div>
  );
}

/** Everyone picked, small, whoever is on the most sheets first. A click opens that student's report. */
export function Everyone({ page, scale, isWholeClass }: Omit<Shown, 'across'> & { readonly isWholeClass: boolean }) {
  return (
    <div className={css['everyone']} data-whole={isWholeClass || undefined}>
      {page.inOrder.map(({ id, name }) => {
        const of = page.filled.get(id);
        if (!of) return null;
        const badge = badgeOf(of.fit);
        return (
          <section key={id} className={css['student']} aria-label={name}>
            <h2 className={css['who']}>
              <span>{name}</span>
              <span className={css['badge']} data-look={badge.look} title={badge.why || undefined}>
                {badge.words}
              </span>
            </h2>
            <div className={css['sides']}>
              {of.sides.map((_, at) => (
                <Slot key={at} page={page} scale={scale} isOver={isOver(of, at)}>
                  <Side {...of} at={at} size={page.paper} />
                </Slot>
              ))}
            </div>
            <button type="button" className={css['open']} aria-label={name} onClick={() => page.show(id)} />
          </section>
        );
      })}
    </div>
  );
}

/** Where the sheets are shown. It scrolls; the bars round it don't. */
export const Pane = (props: { readonly at: RefObject<HTMLDivElement | null>; readonly children: ReactNode }) => (
  <div ref={props.at} className={css['pane']} data-pages>
    {props.children}
  </div>
);
