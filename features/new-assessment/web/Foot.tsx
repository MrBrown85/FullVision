import { useDoor } from '../../../data-api/useDoor.ts';
import button from '../../../ui/Button.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { countsToward } from '../model/foot.ts';
import { goneWords } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';
import type { SaveAs } from '../model/saving.ts';
import css from './Foot.module.css';
import type { Form } from './useNewAssessment.tsx';

interface Way {
  readonly as: SaveAs;
  readonly words: string;
  readonly tip?: string;
}

const NEW: readonly Way[] = [
  { as: 'draft', words: LABELS.asDraft, tip: LABELS.draftTip },
  { as: 'another', words: LABELS.another, tip: LABELS.anotherTip },
  { as: 'create', words: LABELS.create },
];
const SAVE: Way = { as: 'save', words: LABELS.save };
const waysOf = ({ editing }: Form): readonly Way[] => {
  if (!editing) return NEW;
  return editing.isDraft ? [SAVE, { as: 'assign', words: LABELS.assign }] : [SAVE];
};

/** What it counts toward and the buttons. Always in view, whatever is scrolled. */
export function Foot(props: {
  readonly form: Form;
  readonly onLeave: () => void;
  readonly onSave: (as: SaveAs) => void;
}) {
  const { form } = props;
  const problem = form.problemAt('form');
  const ways = waysOf(form);
  return (
    <footer className={css['foot']}>
      <div className={css['inside']}>
        <p role="status" className={css['gone']}>
          {goneWords(form.gone)}
        </p>
        {problem && (
          <p role="alert" className={css['stop']}>
            {problem}
          </p>
        )}
        <div className={css['says']}>
          <p role="status">{form.said}</p>
          <Counts form={form} />
        </div>
        <div className={css['answers']}>
          <button type="button" className={button['outline']} onClick={props.onLeave}>
            {SHARED.cancel}
          </button>
          {ways.map(({ as, words, tip }) => (
            <button
              key={as}
              type="button"
              title={tip}
              className={button[as === ways.at(-1)?.as ? 'main' : 'outline']}
              // The second press of a double click must not take the keyboard from what the first stopped at.
              onMouseDown={event => event.detail > 1 && event.preventDefault()}
              onClick={() => props.onSave(as)}
            >
              {words}
            </button>
          ))}
        </div>
      </div>
    </footer>
  );
}

/** What the draft counts toward isn't kept by the door, so it is made into words, which compare. */
function Counts({ form }: { readonly form: Form }) {
  const strong = useDoor(() => countsToward(form.classId, form.draft).strong);
  const rest = useDoor(() => countsToward(form.classId, form.draft).rest);
  return (
    <p aria-live="polite">
      {strong && <strong>{strong}</strong>} {rest}
    </p>
  );
}
