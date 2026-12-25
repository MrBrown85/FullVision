import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { hidesChecklists, readLevelWords } from '../../../../data-api/grading.ts';
import type { AssessmentId, RowId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import {
  boxTicked,
  competencyCleared,
  competencyPicked,
  competencySigned,
  levelCleared,
  levelPicked,
  signPicked,
} from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import type { Line } from '../../model/lines.ts';
import type { LineComment } from '../../model/rowComments.ts';
import { usePage } from '../pageContext.ts';
import { afterComment, isRowKey, stepRow } from './keys.ts';
import { LevelBar } from './LevelBar.tsx';
import css from './LineRow.module.css';
import { Alone } from './Alone.tsx';
import { RowComment } from './RowComment.tsx';
import { useStacked } from './useStacked.ts';

interface Props {
  readonly assessmentId: AssessmentId;
  readonly rowId: RowId;
  readonly name: string;
  readonly words: string;
  readonly line: Line;
  readonly byCompetency: boolean;
}

/** One line of a row: whose or what it is, its levels, and under them its checklist and comment. */
export function LineRow(props: Props) {
  const { name, line } = props;
  const row = useLine(props);
  const { boxes, notes } = row;
  const showsWords = useDoor(readLevelWords) === 'show';
  const hasWords = showsWords && line.ticked === null && !boxes.isSingle && line.levels.some(({ words }) => words);
  const called = line.who ? `${name}, ${line.who}` : name;
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a row of the grid: its keys give it a level
    <div
      className={css['row']}
      role="group"
      aria-label={called}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard moves by row, as in the Gradebook
      tabIndex={0}
      data-row={line.isLocked ? 'locked' : 'open'}
      onKeyDown={row.onKey}
    >
      <div className={css['side']}>
        <span className={css['name']} title={props.words || name}>
          {line.who || name}
        </span>
        <Tools name={called} line={line} boxes={boxes} notes={notes} />
        {boxes.isOpen && line.advice && (
          <p className={css['advice']} data-level={line.advice.level || undefined}>
            <b>{line.advice.words}</b> {line.advice.hint}
          </p>
        )}
      </div>
      <div className={css['main']}>
        <LevelBar line={line} label={called} onPick={row.onPick} onSign={row.onSign} />
        {hasWords && <Words line={line} />}
        {boxes.isOpen && <Checklist line={line} onTick={row.onTick} />}
        <Comments row={row} rowId={props.rowId} comments={line.comments} />
        <Alone cell={row.cell} rowId={props.rowId} lines={line.alone} isOpen={boxes.isSingle || notes.isOpen} />
      </div>
    </div>
  );
}

type Row = ReturnType<typeof useLine>;

const Comments = (props: { readonly row: Row; readonly rowId: RowId; readonly comments: Line['comments'] }) => {
  const { boxes, notes, cell } = props.row;
  return props.comments.map(comment => (
    <RowComment
      key={comment.which}
      cell={cell}
      rowId={props.rowId}
      comment={comment}
      isOpen={boxes.isSingle || notes.isOpen}
      hasLabel={boxes.isSingle}
      onOpen={notes.open}
      onNext={notes.next}
    />
  ));
};

const isSinglePoint = (comments: readonly LineComment[]): boolean => comments.length > 1;

function useLine({ assessmentId, rowId, line, byCompetency }: Props) {
  const { classId, tell } = usePage();
  const isHidden = useDoor(hidesChecklists);
  const [flipped, setFlipped] = useState(false);
  const [isNoting, setNoting] = useState(false);
  const cell: Cell = { classId, assessmentId, studentId: line.studentId };
  const row = useRef<HTMLElement>(null);
  const onPick = (key: number) =>
    tell(byCompetency ? competencyPicked(cell, rowId, key) : levelPicked(cell, rowId, key));
  const onSign = (sign: -1 | 1) =>
    tell(byCompetency ? competencySigned(cell, rowId, sign) : signPicked(cell, rowId, sign));
  const isOpen = line.ticked !== null && !byCompetency && isHidden === flipped;
  const boxes = { isOpen, isSingle: isSinglePoint(line.comments), toggle: () => setFlipped(!flipped) };
  const notes = {
    isOpen: isNoting,
    open: () => setNoting(true),
    toggle: () => setNoting(!isNoting),
    next: (from: HTMLElement) => {
      setNoting(false);
      afterComment(from);
    },
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    row.current = event.currentTarget;
    if (
      isRowKey(event) &&
      keyDoes(event, {
        line,
        onPick,
        onSign,
        boxes,
        notes,
        clear: () => tell((byCompetency ? competencyCleared : levelCleared)(cell, rowId)),
      })
    )
      event.preventDefault();
  };
  return {
    cell,
    boxes,
    notes,
    onPick,
    onSign,
    onKey,
    onTick: (id: Tick, isOn: boolean) => tell(boxTicked(cell, rowId, id, isOn)),
  };
}

type Tick = Line['levels'][number]['checks'][number]['id'];

interface Keys {
  readonly line: Line;
  readonly onPick: (key: number) => void;
  readonly onSign: (sign: -1 | 1) => void;
  readonly boxes: { readonly toggle: () => void };
  readonly notes: { readonly toggle: () => void };
  readonly clear: () => void;
}

/** 1 to 4 (or 6) give a level and go down, + and − fine-tune it, 0 and Delete clear it, K opens the checklist and C the
    comment, and the arrows go up and down. */
function keyDoes(event: KeyboardEvent<HTMLElement>, does: Keys): boolean {
  const { key, currentTarget: row } = event;
  if (key === 'ArrowDown' || key === 'ArrowUp') return stepRow(row, key === 'ArrowDown' ? 1 : -1);
  if (key.toLowerCase() === 'c' && does.line.comments.length) does.notes.toggle();
  else if (key.toLowerCase() === 'k' && does.line.ticked !== null) does.boxes.toggle();
  else if (does.line.isLocked) return false;
  else if (does.line.levels.some(level => String(level.key) === key)) {
    if (!does.line.levels.some(level => String(level.key) === key && level.isChosen)) does.onPick(Number(key));
    stepRow(row, 1);
  } else if (key === '+' || key === '=') does.onSign(1);
  else if (key === '-' || key === '_') does.onSign(-1);
  else if (key === '0' || key === 'Backspace' || key === 'Delete') does.clear();
  else return false;
  return true;
}

function Tools(props: {
  readonly name: string;
  readonly line: Line;
  readonly boxes: Row['boxes'];
  readonly notes: Row['notes'];
}) {
  const { name, line, boxes, notes } = props;
  const hasNote = [...line.comments, ...line.alone.map(({ comment }) => comment)].some(({ text }) => text);
  const hasBoxes = line.ticked !== null;
  if (!hasBoxes && (boxes.isSingle || !line.comments.length)) return null;
  return (
    <div className={css['tools']}>
      {hasBoxes && (
        <button
          type="button"
          className={css['tool']}
          aria-expanded={boxes.isOpen}
          aria-label={`Checklist for ${name}, ${line.ticked} ticked`}
          title="Checklist (K)"
          onClick={boxes.toggle}
        >
          {line.ticked ? `✓ ${line.ticked}` : LABELS.checklist}
        </button>
      )}
      {!boxes.isSingle && line.comments.length > 0 && (
        <button
          type="button"
          className={css['tool']}
          data-filled={hasNote || undefined}
          aria-expanded={notes.isOpen}
          aria-label={`Comment on ${name}`}
          title="Comment (C)"
          onClick={notes.toggle}
        >
          {LABELS.comment}
        </button>
      )}
    </div>
  );
}

/** What the rubric says at each level, under its button. */
function Words({ line }: { readonly line: Line }) {
  const columns = useRef<HTMLDivElement>(null);
  useStacked(columns);
  return (
    <div ref={columns} className={css['columns']} data-columns>
      {line.levels.map(({ key, level, name, words, isChosen }) => (
        <p key={key} data-level={level} data-chosen={isChosen || undefined}>
          <b className={css['legend']}>{name}</b>
          {words}
        </p>
      ))}
    </div>
  );
}

/** A column of boxes under each level. */
function Checklist(props: { readonly line: Line; readonly onTick: (id: Tick, isOn: boolean) => void }) {
  const columns = useRef<HTMLDivElement>(null);
  useStacked(columns);
  return (
    <div ref={columns} className={css['columns']} data-columns>
      {props.line.levels.map(({ key, level, name, checks, isChosen }) => (
        <fieldset key={key} data-level={level} data-chosen={isChosen || undefined} disabled={props.line.isLocked}>
          <legend className={css['legend']}>{name}</legend>
          {checks.map(({ id, words, isTicked }) => (
            <label key={id} className={css['check']}>
              <input type="checkbox" checked={isTicked} onChange={({ target }) => props.onTick(id, target.checked)} />
              <span>{words}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}
