import type { Sheet, SheetPage as Page } from '../model/sheet.ts';
import css from './SheetPage.module.css';

interface Props {
  readonly sheet: Sheet;
  readonly page: Page;
}

const tall = (inches: number) => ({ height: `${inches}in` });

const Lines = ({ of }: { readonly of: readonly string[] }) => of.map((line, i) => <p key={i}>{line}</p>);

/** One page of the printed sheet, as wide and as tall as the paper inside its margins. */
export function SheetPage({ sheet, page }: Props) {
  const { sizes, facts } = sheet;
  const { width, height, text } = sizes;
  return (
    <section
      className={css['page']}
      data-paper={sheet.paper}
      data-sheet={sheet.kind}
      style={{ width: `${width}in`, ...tall(height), fontSize: `${text}pt` }}
    >
      <header className={css['header']} style={tall(sizes.header)}>
        <p className={css['school']}>{sheet.school}</p>
        <h2 className={css['title']}>{sheet.title}</h2>
        <p className={css['printed']}>
          {page.at}
          <span>{sheet.printed}</span>
        </p>
        <div className={css['facts']}>
          {facts.map(({ name, value }) => (
            <p key={name}>
              <b>{name}:</b> {value}
            </p>
          ))}
        </div>
      </header>
      <Grid sheet={sheet} page={page} />
      <footer className={css['key']} style={tall(sizes.key)}>
        {sheet.key}
      </footer>
    </section>
  );
}

function Grid({ sheet: { sizes }, page }: Props) {
  const widths = [sizes.number, sizes.name, ...page.heads.map(({ width }) => width)].filter(Boolean);
  const total = widths.reduce((sum, width) => sum + width, 0);
  return (
    <table className={css['grid']} style={{ width: `${total}in` }}>
      <colgroup>
        {widths.map((width, i) => (
          <col key={i} style={{ width: `${width}in` }} />
        ))}
      </colgroup>
      <Heads sizes={sizes} page={page} />
      <tbody>
        {page.rows.map(({ id, kind, number, name, cells }) => (
          <tr key={id} data-kind={kind} style={tall(page.rowHeight)}>
            {kind === 'average' && <th colSpan={widths.length - cells.length}>Class Average</th>}
            {kind !== 'average' && sizes.number > 0 && <td className={css['number']}>{number}</td>}
            {kind !== 'average' && sizes.name > 0 && <td>{name}</td>}
            {cells.map(({ lines, isLate }, i) => (
              <td key={i} className={css['box']} {...rule(page.heads[i])}>
                <Lines of={lines} />
                {isLate && <b className={css['late']}>L</b>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The heavier rule at the left of a column. */
const rule = (head: Page['heads'][number] | undefined) => ({
  'data-start': head?.isStart || undefined,
  'data-final': head?.isFinal || undefined,
});

/** The categories or weeks over their columns, then each column's title, turned to read up it. */
function Heads({ sizes, page }: { readonly sizes: Sheet['sizes']; readonly page: Page }) {
  return (
    <thead style={{ fontSize: `${sizes.headText}pt` }}>
      <tr className={css['bands']} style={tall(sizes.band)}>
        {[{ name: '', count: sizes.number && sizes.name ? 2 : 1, isOpen: true }, ...page.bands].map((band, i) => (
          <th key={i} colSpan={band.count} data-start={i > 0 || undefined} data-open={band.isOpen || undefined}>
            {band.name}
          </th>
        ))}
      </tr>
      <tr className={css['heads']} style={tall(sizes.titles)}>
        {sizes.number > 0 && <th className={css['number']}>Pupil #</th>}
        {sizes.name > 0 && <th>Name</th>}
        {page.heads.map((head, i) => (
          <th key={i} className={css['head']} {...rule(head)}>
            <div style={tall(sizes.titles)}>
              <div className={css['turned']}>
                <Lines of={head.title} />
              </div>
              <Lines of={head.under} />
            </div>
          </th>
        ))}
      </tr>
    </thead>
  );
}
