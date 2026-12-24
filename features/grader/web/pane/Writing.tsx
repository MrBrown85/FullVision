import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import type { HandInId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { WritingBlock, WritingLine, WritingRun } from '../../../../data-api/studentWork.ts';
import { openWriting } from '../../../../data-api/studentWork.ts';
import { LABELS } from '../../model/labels.ts';
import type { Room } from '../../model/view.ts';
import { Said } from '../Said.tsx';
import { WordFile } from './Files.tsx';
import css from './Writing.module.css';

/** The words' size at 100%, in pixels. */
const READ_AT = 16;

interface Opened {
  /** Whose it is: what comes for one hand-in is never drawn for another. */
  readonly id: HandInId;
  readonly blocks: readonly WritingBlock[] | null;
}

/** Null while it is on its way. */
function useWriting({ classId, assessmentId, studentId }: Cell, id: HandInId) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let isLeft = false;
    const came = (blocks: Opened['blocks']) => {
      if (!isLeft) setOpened({ id, blocks });
    };
    openWriting({ classId, assessmentId, studentId }, id).then(came, () => came(null));
    return () => {
      isLeft = true;
    };
  }, [classId, assessmentId, studentId, id, tries]);
  const again = () => {
    setOpened(null);
    setTries(tries + 1);
  };
  return { opened: opened?.id === id ? opened : null, again };
}

/** What a student typed, on a white sheet the width of a page and at least as tall. Its words keep a size to read at, and
    grow with the zoom. */
export function Writing(props: {
  readonly cell: Cell;
  readonly id: HandInId;
  readonly by: string;
  readonly size: Room;
  readonly zoom: number;
}) {
  const { width, height } = props.size;
  const { opened, again } = useWriting(props.cell, props.id);
  return (
    <section className={css['whole']} style={{ width }} data-sheet="writing" aria-label={props.by || LABELS.writing}>
      {props.by && <h3 className={css['by']}>{props.by}</h3>}
      <WordFile cell={props.cell} id={props.id} />
      <div className={css['sheet']} style={{ minHeight: height, fontSize: (READ_AT * props.zoom) / 100 }}>
        {!opened && <Said words={LABELS.writingOpening} />}
        {opened && !opened.blocks && <Said words={LABELS.writingFailed} onAgain={again} />}
        {opened?.blocks?.map((block, at) => (
          <Block key={at} block={block} />
        ))}
      </div>
    </section>
  );
}

function Block({ block }: { readonly block: WritingBlock }) {
  const { kind, lines, rows } = block;
  if (kind === 'table') return <Table rows={rows} />;
  if (kind === 'ul' || kind === 'ol') return listOf(kind, lines);
  const Tag = kind;
  return (
    <Tag>
      <Line line={lines[0]} />
    </Tag>
  );
}

const Table = ({ rows }: Pick<WritingBlock, 'rows'>) => (
  <table>
    <tbody>
      {rows.map((row, at) => (
        <tr key={at}>
          {row.map((cell, across) => (
            <td key={across}>
              <Line line={cell} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

/** A list, with the deeper items after each one in a list inside it. */
function listOf(Tag: 'ul' | 'ol', lines: readonly WritingLine[], depth = 0): ReactNode {
  const starts = lines.flatMap(({ depth: at }, index) => (index === 0 || at <= depth ? [index] : []));
  return (
    <Tag>
      {starts.map((start, at) => {
        const inside = lines.slice(start + 1, starts[at + 1]);
        return (
          <li key={start}>
            <Line line={lines[start]} />
            {inside.length > 0 && listOf(Tag, inside, depth + 1)}
          </li>
        );
      })}
    </Tag>
  );
}

const Line = ({ line }: { readonly line: WritingLine | undefined }) =>
  line?.runs.length ? line.runs.map((run, at) => <Run key={at} run={run} />) : <br />;

function Run({ run }: { readonly run: WritingRun }) {
  let words: ReactNode = run.text;
  if (run.isUnderlined) words = <u>{words}</u>;
  if (run.isItalic) words = <em>{words}</em>;
  if (run.isBold) words = <strong>{words}</strong>;
  if (run.raised === 'sup') words = <sup>{words}</sup>;
  if (run.raised === 'sub') words = <sub>{words}</sub>;
  // Its colours are today's own (shared/writing-marks.css).
  if (run.highlight !== 'none') words = <mark className={`wm-hl wm-hl-${run.highlight}`}>{words}</mark>;
  return run.isLink ? <span className={css['link']}>{words}</span> : words;
}
