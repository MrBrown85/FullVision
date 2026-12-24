import { useState } from 'react';
import type { CategoryId, ClassId } from '../../../data-api/ids.ts';
import type { WeightedCategory } from '../../../data-api/percentSetup.ts';
import { Picker } from '../../../ui/Picker.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { PercentDraft } from '../model/percentDraft.ts';
import {
  changeCategory,
  deletingCategory,
  dropCategory,
  moveWork,
  placeCategory,
  savedOthers,
  workIn,
} from '../model/percentDraft.ts';
import { askDeleteOnly, MODES, modeName, movingSaid, uncategorizedSaid } from '../model/percentWords.ts';
import css from './Categories.module.css';
import parts from './Parts.module.css';

/** The saved categories, a line of text each. */
export const CategoryLines = ({ categories }: { readonly categories: readonly WeightedCategory[] }) => (
  <div>
    {categories.map(({ id, name, weight, mode }) => (
      <div key={id} className={css['category']} data-rest>
        <span>{name || LABELS.unnamed}</span>
        <span>{weight}%</span>
        <span>{modeName(mode)}</span>
      </div>
    ))}
  </div>
);

interface Props {
  readonly classId: ClassId;
  readonly draft: PercentDraft;
  readonly onChange: (draft: PercentDraft) => void;
  readonly ask: Ask;
  readonly say: (words: string) => void;
}

/** The categories to type. One that holds work asks where the work goes before it is deleted. */
export function CategoryRows({ classId, draft, onChange, ask, say }: Props) {
  const [moving, setMoving] = useState<CategoryId | null>(null);
  const [dragged, setDragged] = useState<CategoryId | null>(null);
  const remove = async (id: CategoryId) => {
    const how = deletingCategory(classId, draft, id);
    if (how === 'move') return setMoving(id);
    if (how === 'wait') return say(LABELS.saveNewFirst);
    const question = how === 'ask' && askDeleteOnly(workIn(classId, draft, id).length);
    if (question && !(await ask({ ...question, message: question.words.join('\n'), isDanger: true }))) return undefined;
    return onChange(dropCategory(draft, id));
  };
  return (
    <div className={css['list']}>
      {draft.categories.map((category, at) =>
        category.id === moving ? (
          <MoveWork
            key={category.id}
            says={movingSaid(workIn(classId, draft, category.id).length, category.name)}
            to={savedOthers(draft, category.id)}
            onCancel={() => setMoving(null)}
            onMove={to => {
              setMoving(null);
              onChange(dropCategory(moveWork(classId, draft, category.id, to), category.id));
            }}
          />
        ) : (
          <Row
            key={category.id}
            category={category}
            onChange={to => onChange(changeCategory(draft, category.id, to))}
            onPlace={by => onChange(placeCategory(draft, category.id, at + by))}
            onDrag={() => setDragged(category.id)}
            onDrop={() => dragged && onChange(placeCategory(draft, dragged, at))}
            onRemove={() => void remove(category.id).catch(reportError)}
          />
        ),
      )}
    </div>
  );
}

function Row(props: {
  readonly category: WeightedCategory;
  readonly onChange: (to: Partial<Omit<WeightedCategory, 'id'>>) => void;
  readonly onPlace: (by: number) => void;
  readonly onDrag: () => void;
  readonly onDrop: () => void;
  readonly onRemove: () => void;
}) {
  const { category, onChange } = props;
  const name = category.name || LABELS.unnamed;
  return (
    <div
      className={css['category']}
      onDragOver={event => event.preventDefault()}
      onDrop={event => {
        event.preventDefault();
        props.onDrop();
      }}
    >
      <Handle name={name} onDrag={props.onDrag} onPlace={props.onPlace} />
      <input
        className={parts['input']}
        aria-label={LABELS.categoryName}
        placeholder={LABELS.categoryName}
        value={category.name}
        onChange={event => onChange({ name: event.target.value })}
      />
      <Weight weight={category.weight} onType={weight => onChange({ weight })} />
      <span aria-hidden="true">%</span>
      <Picker
        label={`${name} ${LABELS.calculation}`}
        choices={MODES}
        chosen={category.mode}
        onChoose={mode => onChange({ mode })}
      />
      <button
        type="button"
        className={css['remove']}
        aria-label={`${LABELS.deleteCategory}: ${name}`}
        onClick={props.onRemove}
      >
        ✕
      </button>
    </div>
  );
}

/** Dragged, or moved with ↑ and ↓. */
function Handle(props: { readonly name: string; readonly onDrag: () => void; readonly onPlace: (by: number) => void }) {
  const { name, onDrag, onPlace } = props;
  return (
    <button
      type="button"
      draggable
      className={css['handle']}
      aria-label={`${LABELS.moveCategory}: ${name}`}
      onDragStart={onDrag}
      onKeyDown={event => {
        const by = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
        if (!by) return;
        event.preventDefault();
        onPlace(by);
      }}
    >
      ⋮⋮
    </button>
  );
}

/** Emptied, it counts as 0 and stays empty while it is typed in. */
function Weight({ weight, onType }: { readonly weight: number; readonly onType: (weight: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      className={parts['input']}
      type="number"
      min={0}
      max={100}
      aria-label={LABELS.weightPercent}
      value={typed ?? String(weight)}
      onChange={event => {
        setTyped(event.target.value);
        onType(Math.max(0, Number.parseFloat(event.target.value) || 0));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}

function MoveWork(props: {
  readonly says: string;
  readonly to: readonly WeightedCategory[];
  readonly onCancel: () => void;
  readonly onMove: (to: CategoryId) => void;
}) {
  const [to, setTo] = useState(props.to[0]?.id);
  return (
    <div className={css['moving']}>
      <span>{props.says}</span>
      <Picker label={LABELS.moveTo} isSmall choices={props.to} chosen={to ?? ''} onChoose={setTo} />
      <button type="button" className={parts['outline']} onClick={props.onCancel}>
        {LABELS.cancel}
      </button>
      <button type="button" className={parts['main']} onClick={() => to && props.onMove(to)}>
        {LABELS.moveAndDelete}
      </button>
    </div>
  );
}

/** Work that counts toward no letter grade. Nothing is chosen for the teacher. */
export function Uncategorized(props: {
  readonly classId: ClassId;
  readonly draft: PercentDraft;
  /** Null while the card is locked. */
  readonly onChange: ((draft: PercentDraft) => void) | null;
}) {
  const { classId, draft, onChange } = props;
  const [to, setTo] = useState<CategoryId | ''>('');
  const count = draft.categories.length ? workIn(classId, draft, null).length : 0;
  if (!count) return null;
  return (
    <div className={css['moving']}>
      <span>{uncategorizedSaid(count)}</span>
      {onChange && (
        <>
          <Picker
            label={LABELS.moveTo}
            isSmall
            placeholder={LABELS.chooseCategory}
            choices={savedOthers(draft, null)}
            chosen={to}
            onChoose={setTo}
          />
          <button
            type="button"
            className={parts['main']}
            disabled={!to}
            onClick={() => to && onChange(moveWork(classId, draft, null, to))}
          >
            {LABELS.move}
          </button>
        </>
      )}
    </div>
  );
}
