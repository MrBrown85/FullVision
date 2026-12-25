import type { RefObject } from 'react';
import { useRef, useState } from 'react';
import { addFiles, offersWorkLinks } from '../../../../data-api/handIn.ts';
import type { ClassId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { Point } from '../../../../ui/PointMenu.tsx';
import { PointMenu } from '../../../../ui/PointMenu.tsx';
import { LABELS } from '../../model/labels.ts';
import { refused } from '../../model/told.ts';
import { usePage } from '../pageContext.ts';
import css from './AttachWork.module.css';
import { LinkForm } from './LinkForm.tsx';
import { toWorkIcon } from './toWorkIcon.ts';

/** What the Grader's Add Work takes. */
const TAKES =
  'image/*,.heic,.heif,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Puts files in as the student's work. Why one couldn't go in is said on the page. */
function useAdding(cell: Cell) {
  const { tell } = usePage();
  const [isBusy, setBusy] = useState(false);
  const put = async (chosen: readonly File[]) => {
    setBusy(true);
    const problem = await addFiles(cell, chosen);
    setBusy(false);
    tell(refused(problem));
    toWorkIcon(cell);
  };
  return { isBusy, put };
}

const linesFor = (classId: ClassId) => [
  { id: 'files' as const, name: LABELS.imageOrPdf, icon: 'photo' as const },
  ...(offersWorkLinks(classId) ? [{ id: 'link' as const, name: LABELS.link, icon: 'link' as const }] : []),
];

/** The computer's own box for choosing files, which the menu opens. */
const Picker = (props: {
  readonly box: RefObject<HTMLInputElement | null>;
  readonly label: string;
  readonly onChoose: (files: readonly File[]) => void;
}) => (
  <input
    ref={props.box}
    type="file"
    multiple
    hidden
    accept={TAKES}
    aria-label={props.label}
    onChange={({ currentTarget }) => {
      const chosen = [...(currentTarget.files ?? [])];
      currentTarget.value = '';
      if (chosen.length) props.onChoose(chosen);
    }}
  />
);

/** + on a student's row with nothing in: a small menu to attach files or a link as their work. */
export function AttachWork({ cell, called }: { readonly cell: Cell; readonly called: string }) {
  const button = useRef<HTMLButtonElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [at, setAt] = useState<Point | null>(null);
  const [isLinking, setLinking] = useState(false);
  const { isBusy, put } = useAdding(cell);
  const label = `${isBusy ? 'Adding work' : 'Attach Work'} for ${called}`;
  const open = () => {
    const box = button.current?.getBoundingClientRect();
    if (box) setAt({ x: box.left, y: box.bottom + 4 });
  };
  return (
    <span className={css['whole']}>
      <button
        ref={button}
        type="button"
        className={css['plus']}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={at !== null || isLinking}
        disabled={isBusy}
        onClick={open}
      >
        +
      </button>
      <Picker box={files} label={label} onChoose={chosen => void put(chosen).catch(reportError)} />
      {at && (
        <PointMenu
          label={label}
          at={at}
          groups={[linesFor(cell.classId)]}
          isByKey
          onChoose={id => {
            setAt(null);
            if (id === 'files') files.current?.click();
            else setLinking(true);
          }}
          onClose={() => setAt(null)}
        />
      )}
      {isLinking && <LinkForm cell={cell} called={called} opener={button} onClose={() => setLinking(false)} />}
    </span>
  );
}
