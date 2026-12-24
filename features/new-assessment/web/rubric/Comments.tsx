import type { KeyboardEvent } from 'react';
import { useRef } from 'react';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { RubricRow } from '../../../../data-api/wholeRubric.ts';
import { COMMENT_LENGTH, MOST_COMMENTS, readCommentUses, readOverallUses } from '../../../../data-api/wholeRubric.ts';
import { LABELS } from '../../model/labels.ts';
import { withComment, withOverallComment } from '../../model/rubricEdit.ts';
import css from './Comments.module.css';
import { useEditing } from './editing.ts';
import grid from './Grid.module.css';

/** The comments kept at one level of a row, to give again while grading. No student sees one until it is given. */
export function RowComments({ row, level }: { readonly row: RubricRow; readonly level: number }) {
  const { classId, rubric, changeRow, comments, setComments } = useEditing();
  const uses = useDoor(() => readCommentUses(classId, rubric.id, row.id));
  return (
    <Lines
      texts={row.comments.filter(comment => comment.level === level).map(({ text }) => text)}
      label={LABELS.giveComment}
      isOpen={comments === row.id}
      hasRoom={row.comments.length < MOST_COMMENTS}
      usesOf={text => uses[`${level}|${text}`] ?? 0}
      onOpen={() => setComments(row.id)}
      onType={(at, text) => changeRow(row.id, now => withComment(now, level, at, text))}
    />
  );
}

/** The last row: comments on the whole piece. */
export function OverallRow({ span }: { readonly span: number }) {
  const { classId, rubric, change, comments, setComments } = useEditing();
  const uses = useDoor(() => readOverallUses(classId, rubric.id));
  const isOpen = comments === 'overall';
  if (!isOpen && !rubric.comments.some(text => text.trim())) return null;
  return (
    <tr>
      <th scope="row">
        <b className={grid['name']}>{LABELS.overallComment}</b>
      </th>
      <td colSpan={span}>
        <Lines
          texts={rubric.comments}
          label={LABELS.giveOverall}
          isOpen={isOpen}
          hasRoom={rubric.comments.length < MOST_COMMENTS}
          usesOf={text => uses[text] ?? 0}
          onOpen={() => setComments('overall')}
          onType={(at, text) => change(now => withOverallComment(now, at, text))}
        />
      </td>
    </tr>
  );
}

interface LinesProps {
  readonly texts: readonly string[];
  readonly label: string;
  readonly isOpen: boolean;
  readonly hasRoom: boolean;
  readonly usesOf: (text: string) => number;
  readonly onOpen: () => void;
  readonly onType: (at: number, text: string) => void;
}

/** Open, a line to type in for each, and an empty one after them. Closed, a bubble for each. */
function Lines(props: LinesProps) {
  const { texts, isOpen, usesOf } = props;
  const list = useRef<HTMLDivElement>(null);
  const boxes = () => [...(list.current?.querySelectorAll('textarea') ?? [])];
  const openAt = (at: number) => {
    props.onOpen();
    requestAnimationFrame(() => boxes()[at]?.focus());
  };
  // Return ends a line and goes to the next: it never makes a second line in one.
  const press = (event: KeyboardEvent, at: number) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    boxes()[at + 1]?.focus();
  };
  const shown = isOpen && props.hasRoom && texts.at(-1) !== '' ? [...texts, ''] : texts;
  if (!isOpen && !texts.some(text => text.trim())) return null;
  // A comment has no id of its own: it is its place.
  return (
    <div ref={list} className={css['lines']}>
      {shown.map((text, at) =>
        isOpen ? (
          <span key={at} className={css['line']}>
            <textarea
              className={css['typed']}
              rows={1}
              maxLength={COMMENT_LENGTH}
              aria-label={props.label}
              placeholder={LABELS.addComment}
              value={text}
              onChange={event => props.onType(at, event.target.value.replaceAll('\n', ' '))}
              onKeyDown={event => press(event, at)}
            />
            <Uses count={usesOf(text)} />
          </span>
        ) : (
          <button key={at} type="button" className={css['bubble']} title={text} onClick={() => openAt(at)}>
            <span>{text}</span> <Uses count={usesOf(text)} />
          </button>
        ),
      )}
    </div>
  );
}

/** How many students have it. */
const Uses = ({ count }: { readonly count: number }) => count > 0 && <span className={css['uses']}>{count}×</span>;
