import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import type { StickerCodes } from '../../../data-api/stickerSheets.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { PAGE_LABELS } from '../model/pageLabels.ts';
import parts from './Parts.module.css';
import css from './StickerSheets.module.css';

const PAPERS = [
  { id: 'stickers', name: PAGE_LABELS.stickerSheets },
  { id: 'plain', name: PAGE_LABELS.plainPaper },
] as const;

/** Whose sheets, and what they print on. */
export function StickerChoices(props: {
  readonly students: readonly PageStudent[];
  readonly codes: StickerCodes['codes'];
  /** Null for everyone. */
  readonly picked: readonly StudentId[] | null;
  readonly isPlain: boolean;
  readonly onPick: (picked: readonly StudentId[] | null) => void;
  readonly onPlain: (isPlain: boolean) => void;
}) {
  const { students, codes, picked, onPick } = props;
  return (
    <div className={parts['stack']}>
      <Picker
        label={PAGE_LABELS.whichStudents}
        choices={[
          { id: 'all', name: `${PAGE_LABELS.allStudents} · ${students.length}` },
          { id: 'some', name: PAGE_LABELS.pickStudents },
        ]}
        chosen={picked ? 'some' : 'all'}
        onChoose={to => onPick(to === 'all' ? null : [])}
      />
      {picked && (
        <div className={css['who']} role="group" aria-label={PAGE_LABELS.pickStudents}>
          {students.map(({ id, name }) => (
            <label key={id}>
              <input
                type="checkbox"
                disabled={!codes.has(id)}
                checked={picked.includes(id)}
                onChange={event => onPick(event.target.checked ? [...picked, id] : picked.filter(each => each !== id))}
              />{' '}
              {name}
            </label>
          ))}
        </div>
      )}
      <div>
        <Segments
          label={PAGE_LABELS.printOn}
          kind="toggles"
          segments={PAPERS}
          chosen={props.isPlain ? 'plain' : 'stickers'}
          onChoose={paper => props.onPlain(paper === 'plain')}
        />
      </div>
      <p className={parts['hint']}>{PAGE_LABELS.fullSize}</p>
    </div>
  );
}
