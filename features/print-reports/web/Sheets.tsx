import type { PaperBlock, PaperPiece, PaperReport, PaperSize } from '../model/sides.ts';
import { GAP, MARGIN, sideHeight, WIDTH } from '../model/sides.ts';
import css from './Sheets.module.css';

interface Reports {
  readonly reports: readonly PaperReport[];
}

/** Every report once, whole, as wide as it prints: what readSides.ts measures. */
export const ToMeasure = ({ reports }: Reports) =>
  reports.map((report, i) => (
    <article key={i} className={css['ink']} style={{ width: WIDTH - 2 * MARGIN.side }} data-report>
      <Line name={report.name} />
      {report.blocks.map((block, at) => (
        <Block key={at} block={block} from={0} to={block.rows.length} />
      ))}
    </article>
  ));

interface SheetsProps extends Reports {
  /** What goes on each side of each report, as readSides.ts answers. */
  readonly sides: readonly (readonly (readonly PaperPiece[])[])[];
  readonly size: PaperSize;
}

/** Every side as it prints, each student's after the last's. */
export const Sheets = ({ reports, sides, size }: SheetsProps) =>
  reports.map((report, i) =>
    sides[i]?.map((pieces, side) => (
      <article
        key={`${i} ${side}`}
        className={`${css['ink']} ${css['side']}`}
        style={sideStyle(size)}
        data-paper={size}
      >
        {side > 0 && pieces.length > 0 && <Line name={report.name} />}
        {!pieces.length && <p className={css['blank']}>This side is left blank.</p>}
        {pieces.map(({ block, from, to }) => {
          const given = report.blocks[block];
          return given && <Block key={block} block={given} from={from} to={to} />;
        })}
      </article>
    )),
  );

const sideStyle = (size: PaperSize) => ({
  width: WIDTH,
  height: sideHeight(size),
  padding: `${MARGIN.top}px ${MARGIN.side}px ${MARGIN.foot}px`,
  gap: GAP,
});

const Line = ({ name }: { readonly name: string }) => <p data-line>{name} (continued)</p>;

function Block({ block, from, to }: { readonly block: PaperBlock; readonly from: number; readonly to: number }) {
  const { title, text, heads, rows } = block;
  return (
    <section data-block>
      <h2 className={css['title']}>
        {title}
        {from > 0 && ' (continued)'}
      </h2>
      {text && <p>{text}</p>}
      {rows.length > 0 && (
        <table className={css['rows']}>
          <thead>
            <tr>
              {heads.map(head => (
                <th key={head}>{head}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(from, to).map(({ isHeading, cells }, i) => (
              <tr key={from + i} data-cut data-heading={isHeading || undefined}>
                {cells.map((cell, column) => (
                  <td key={column} colSpan={isHeading ? heads.length : 1}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
