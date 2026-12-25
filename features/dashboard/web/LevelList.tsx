import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { Dialog, Popover } from 'react-aria-components';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import type { CurricularRow, LevelList as Listed, Tick } from '../model/competencies.ts';
import { readLevelList } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import type { Ways } from './Dashboard.tsx';
import css from './LevelList.module.css';

export interface OpenTick {
  readonly row: CurricularRow;
  readonly tick: Tick;
  readonly from: HTMLElement;
}

interface Props {
  readonly classId: ClassId;
  readonly open: OpenTick;
  readonly ways: Ways;
  readonly onClose: () => void;
}

/** Kept from the window's edges. */
const EDGE = 8;
const FROM_TICK = 6;

/** Whether a list this tall fits above its tick or below it. */
function fits(tick: HTMLElement, tall: number): boolean {
  const { top, bottom } = tick.getBoundingClientRect();
  return tall <= Math.max(top, window.innerHeight - bottom) - FROM_TICK - EDGE;
}

/** The students at a tick's level, with what would move them on. Nothing once no one is there. It is under its tick, else
 * above it, else beside the tile, and scrolls where it is taller than the window. */
export function LevelList(props: Props) {
  const { classId, open, onClose } = props;
  const from = useRef(open.from);
  const tile = useRef(open.from.closest('section'));
  /** How far down the tile it stands beside. Null under or above the tick. */
  const [beside, setBeside] = useState<number | null>(null);
  const list = useDoor(() => readLevelList(classId, open.row.id, String(open.tick.level)));
  if (!list) return null;
  return (
    <Popover
      className={css['list'] ?? ''}
      triggerRef={beside === null ? from : tile}
      placement={beside === null ? 'bottom start' : 'left top'}
      offset={beside === null ? FROM_TICK : EDGE}
      crossOffset={beside ?? 0}
      isOpen
      onOpenChange={isOpen => !isOpen && onClose()}
      containerPadding={EDGE}
    >
      <Dialog
        ref={inside => {
          if (!inside || !tile.current || fits(open.from, inside.offsetHeight)) return;
          setBeside(open.from.getBoundingClientRect().top - tile.current.getBoundingClientRect().top);
        }}
        className={css['inside'] ?? ''}
        aria-label={list.title}
      >
        <Inside {...props} list={list} />
      </Dialog>
    </Popover>
  );
}

function Inside({ open, ways, onClose, list }: Props & { readonly list: Listed }) {
  /** Tabbing out shuts it, and the keyboard is on its tick again. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const all = event.currentTarget.querySelectorAll('button, a');
    const last = event.shiftKey ? all[0] : all[all.length - 1];
    if (event.key !== 'Tab' || document.activeElement !== last) return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  return (
    <div role="presentation" className={css['parts']} onKeyDown={onKeyDown}>
      <div className={css['head']}>
        <span>{list.title}</span>
        <CloseButton label={LABELS.close} onClose={onClose} />
      </div>
      {list.nextStep && (
        <p className={css['next']}>
          <b>{LABELS.sharedNextStep}</b> {list.nextStep}
        </p>
      )}
      <div className={css['students']}>
        {list.students.map(({ id, name, text }) => (
          <a key={id} className={css['student']} data-level={open.tick.level} href={ways.student(id, 'comps')}>
            {name} <b>{text}</b>
          </a>
        ))}
      </div>
      <a
        className={css['all']}
        href={ways.onCompetency(
          open.row.id,
          list.students.map(({ id }) => id),
        )}
      >
        {LABELS.openTheseStudents}
      </a>
    </div>
  );
}
