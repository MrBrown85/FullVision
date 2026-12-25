import type { ReactNode } from 'react';
import type { WritingBlock, WritingLine, WritingRun } from '../../../../data-api/writing.ts';
import type { PinId } from '../../../../data-api/ids.ts';
import type { RunPiece, ShownPin } from '../../model/pins.ts';
import { piecesOf } from '../../model/pins.ts';
import css from './Writing.module.css';

/** The comments on them, and the one lit. */
interface PinsOn {
  readonly pins: readonly ShownPin[];
  readonly lit: PinId | null;
}

/** What a student typed, with the words comments are pinned to outlined and numbered. */
export const WritingWords = ({ blocks, on }: { readonly blocks: readonly WritingBlock[]; readonly on: PinsOn }) =>
  blocks.map((block, at) => <Block key={at} block={block} on={on} />);

function Block({ block, on }: { readonly block: WritingBlock; readonly on: PinsOn }) {
  const { kind, lines, rows } = block;
  if (kind === 'table') return <Table rows={rows} on={on} />;
  if (kind === 'ul' || kind === 'ol') return listOf(kind, lines, on);
  const Tag = kind;
  return (
    <Tag>
      <Line line={lines[0]} on={on} />
    </Tag>
  );
}

const Table = ({ rows, on }: Pick<WritingBlock, 'rows'> & { readonly on: PinsOn }) => (
  <table>
    <tbody>
      {rows.map((row, at) => (
        <tr key={at}>
          {row.map((cell, across) => (
            <td key={across}>
              <Line line={cell} on={on} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

/** A list, with the deeper items after each one in a list inside it. */
function listOf(Tag: 'ul' | 'ol', lines: readonly WritingLine[], on: PinsOn, depth = 0): ReactNode {
  const starts = lines.flatMap(({ depth: at }, index) => (index === 0 || at <= depth ? [index] : []));
  return (
    <Tag>
      {starts.map((start, at) => {
        const inside = lines.slice(start + 1, starts[at + 1]);
        return (
          <li key={start}>
            <Line line={lines[start]} on={on} />
            {inside.length > 0 && listOf(Tag, inside, on, depth + 1)}
          </li>
        );
      })}
    </Tag>
  );
}

const Line = ({ line, on }: { readonly line: WritingLine | undefined; readonly on: PinsOn }) =>
  line?.runs.length ? line.runs.map((run, at) => <Run key={at} run={run} on={on} />) : <br />;

function Run({ run, on }: { readonly run: WritingRun; readonly on: PinsOn }) {
  let words: ReactNode = piecesOf(run, on.pins).map(piece => <Piece key={piece.start} piece={piece} lit={on.lit} />);
  if (run.isUnderlined) words = <u>{words}</u>;
  if (run.isItalic) words = <em>{words}</em>;
  if (run.isBold) words = <strong>{words}</strong>;
  if (run.raised === 'sup') words = <sup>{words}</sup>;
  if (run.raised === 'sub') words = <sub>{words}</sub>;
  // Its colours are today's own (shared/writing-marks.css), and so is a comment's outline.
  if (run.highlight !== 'none') words = <mark className={`wm-hl wm-hl-${run.highlight}`}>{words}</mark>;
  return run.isLink ? <span className={css['link']}>{words}</span> : words;
}

function Piece({ piece, lit }: { readonly piece: RunPiece; readonly lit: PinId | null }) {
  const { text, start, pins, isStart, isEnd, numbers } = piece;
  const words = <span data-at={start}>{text}</span>;
  if (!pins.length) return words;
  const look = ['wc-mark', isStart && 'is-start', isEnd && 'is-end', pins.some(id => id === lit) && 'is-lit'];
  return (
    <>
      <mark className={look.filter(Boolean).join(' ')} data-pins={pins.join(' ')}>
        {words}
      </mark>
      {numbers.map(({ id, number }) => (
        <span key={id} className={css['number']} data-pins={id} data-number={number} aria-hidden="true" />
      ))}
    </>
  );
}
