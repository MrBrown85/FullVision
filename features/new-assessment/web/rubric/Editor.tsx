import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, RowId } from '../../../../data-api/ids.ts';
import { loadWording } from '../../../../data-api/levelWording.ts';
import type { RubricRow, WholeRubric } from '../../../../data-api/wholeRubric.ts';
import button from '../../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { Segments } from '../../../../ui/Segments.tsx';
import { LABELS } from '../../model/labels.ts';
import { STYLES, tidied, withNewRow, withRow, withStyle } from '../../model/rubricEdit.ts';
import css from './Editor.module.css';
import type { Editing, OpenPart } from './editing.ts';
import { EditingContext, opensUp } from './editing.ts';
import { EditorGrid } from './EditorGrid.tsx';
import { RubricCard } from './RubricCard.tsx';
import { RubricTags, TagPicker } from './RubricTags.tsx';

interface Props {
  readonly classId: ClassId;
  readonly label: string;
  readonly rubric: WholeRubric;
  readonly onChange: (rubric: WholeRubric) => void;
  readonly scored?: Editing['scored'];
  readonly each: (row: RubricRow) => ReactNode;
  /** It opened because the teacher pressed something, so the keyboard comes to its name. */
  readonly isAsked: boolean;
  readonly onSave: (rubric: WholeRubric) => void;
  readonly onCancel: () => void;
}

/** Writing a rubric, in the form and in a window. Escape closes only what is open over it: it never throws away what was
    written. */
export function Editor(props: Props) {
  const { classId, rubric } = props;
  const editing = useEditor(props);
  const { name, isNameless, save } = useName(props);
  useEffect(() => void loadWording().catch(reportError), []);
  return (
    <EditingContext value={editing}>
      <RubricCard
        label={props.label}
        name={
          <input
            ref={name}
            type="text"
            autoComplete="off"
            className={css['name']}
            aria-label={LABELS.rubricName}
            aria-invalid={isNameless}
            placeholder={isNameless ? LABELS.needsName : LABELS.nameRubric}
            value={rubric.name}
            onChange={event => editing.change(now => ({ ...now, name: event.target.value }))}
          />
        }
        meta={
          <Segments
            label={LABELS.style}
            kind="toggles"
            segments={STYLES}
            chosen={rubric.style}
            onChoose={style => editing.change(now => withStyle(now, style))}
          />
        }
        buttons={<Buttons onCancel={props.onCancel} onSave={save} />}
        foot={<Foot editing={editing} />}
      >
        <div className={css['whole']}>
          <span>{LABELS.wholeScores}</span>
          <RubricTags classId={classId} rowId={null} tagIds={rubric.tagIds} />
        </div>
        <EditorGrid />
      </RubricCard>
    </EditingContext>
  );
}

/** A rubric needs a name to be saved: without one its box says so. */
function useName({ rubric, isAsked, onSave }: Props) {
  const [isAskedFor, setIsAskedFor] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isAsked) name.current?.focus({ preventScroll: true });
  }, [isAsked]);
  const save = () => {
    if (rubric.name.trim()) return onSave(tidied(rubric, rubric.name));
    setIsAskedFor(true);
    name.current?.focus();
  };
  return { name, isNameless: isAskedFor && !rubric.name.trim(), save };
}

const Buttons = (props: { readonly onCancel: () => void; readonly onSave: () => void }) => (
  <>
    <button type="button" className={button['outline']} onClick={props.onCancel}>
      {SHARED.cancel}
    </button>
    <button type="button" className={button['main']} onClick={props.onSave}>
      {LABELS.saveRubric}
    </button>
  </>
);

function Foot({ editing }: { readonly editing: Editing }) {
  const { rubric, change, open, setOpen, comments, setComments } = editing;
  const isNew = open?.what === 'tags' && open.id === 'new';
  const fromCompetency = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" className={css['link']} data-add-row onClick={() => change(withNewRow)}>
        {LABELS.addCriterion}
      </button>
      {!rubric.levels && (
        <span className={css['anchor']}>
          <button
            ref={fromCompetency}
            type="button"
            className={css['link']}
            aria-expanded={isNew}
            onClick={({ currentTarget }) =>
              setOpen(isNew ? null : { what: 'tags', id: 'new', isUp: opensUp(currentTarget) })
            }
          >
            {LABELS.fromCompetency}
          </button>
          {isNew && <TagPicker rowId="new" button={fromCompetency} />}
        </span>
      )}
      {comments !== 'overall' && (
        <button type="button" className={css['link']} onClick={() => setComments('overall')}>
          {LABELS.addOverall}
        </button>
      )}
    </>
  );
}

function useEditor({ classId, rubric, onChange, scored = {}, each }: Props): Editing {
  const [open, setOpen] = useState<OpenPart | null>(null);
  const [comments, setComments] = useState<RowId | 'overall' | null>(null);
  const change: Editing['change'] = to => onChange(to(rubric));
  const changeRow: Editing['changeRow'] = (id, to) => change(now => withRow(now, id, to));
  return { classId, rubric, change, changeRow, open, setOpen, comments, setComments, scored, each };
}
