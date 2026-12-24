import { useRef } from 'react';
import { Dialog, Popover } from 'react-aria-components';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import type { CurricularRow, Tick } from '../model/competencies.ts';
import { readLevelList } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import type { Ways } from './Dashboard.tsx';
import css from './LevelList.module.css';

export interface OpenTick {
  readonly row: CurricularRow;
  readonly tick: Tick;
  readonly from: HTMLElement;
}

/** The students at a tick's level, with what would move them on. Nothing once no one is there. */
export function LevelList(props: {
  readonly classId: ClassId;
  readonly open: OpenTick;
  readonly ways: Ways;
  readonly onClose: () => void;
}) {
  const { classId, open, ways, onClose } = props;
  const from = useRef(open.from);
  const list = useDoor(() => readLevelList(classId, open.row.id, String(open.tick.level)));
  if (!list) return null;
  return (
    <Popover
      className={css['list'] ?? ''}
      triggerRef={from}
      isOpen
      onOpenChange={isOpen => !isOpen && onClose()}
      placement="bottom start"
      offset={6}
      containerPadding={8}
    >
      <Dialog className={css['inside'] ?? ''} aria-label={list.title}>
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
      </Dialog>
    </Popover>
  );
}
