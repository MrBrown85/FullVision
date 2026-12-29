import { useRef, useState } from 'react';
import type { Student } from '../../../data-api/students.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import type { BoxKey } from '../model/parts.ts';
import { BOXES } from '../model/parts.ts';
import css from './Boxes.module.css';
import { FactBox } from './FactBox.tsx';
import { NotesPanel } from './NotesPanel.tsx';
import type { PanelAsk } from './panel.ts';
import { SkillsPanel } from './SkillsPanel.tsx';
import { useGlide } from './useGlide.ts';
import type { Ways } from './WriteComments.tsx';
import { useWriting } from './writing.ts';

/** Which boxes are open. The page keeps it from student to student. */
export type OpenBoxes = Readonly<Partial<Record<BoxKey, boolean>>>;

interface Props {
  readonly student: Student;
  readonly facts: readonly string[];
  readonly ways: Ways;
  readonly open: OpenBoxes;
  readonly onOpen: (open: OpenBoxes) => void;
  /** The teacher is in this box now, or in none. */
  readonly onPick: (box: BoxKey | null) => void;
}

const boxOf = (target: EventTarget): BoxKey | null => {
  const at = target instanceof Element && target.closest<HTMLElement>('[data-box]')?.dataset['box'];
  return BOXES.find(({ key }) => key === at)?.key ?? null;
};

/** The student, and the boxes of what FullVision knows of them. */
export function Boxes(props: Props) {
  const { open, onPick } = props;
  const { desk } = useWriting();
  const [search, setSearch] = useState('');
  const [panel, setPanel] = useState<PanelAsk | null>(null);
  const opener = useRef<HTMLElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const onPress = useGlide(column, desk.rows);
  const show = (asked: PanelAsk, from: HTMLElement) => {
    opener.current = from;
    setPanel(asked);
  };
  const close = () => {
    setPanel(null);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  };
  return (
    <div className={css['side']}>
      <div
        ref={column}
        className={css['column']}
        inert={panel !== null}
        onClickCapture={onPress}
        onPointerDown={({ target }) => onPick(boxOf(target))}
        onFocus={({ target }) => onPick(boxOf(target))}
      >
        <Head {...props} search={search} onSearch={setSearch} />
        {BOXES.map(({ key }) => (
          <FactBox
            key={key}
            box={key}
            isOpen={open[key] ?? false}
            search={search}
            onToggle={() => props.onOpen({ ...open, [key]: !open[key] })}
            onPanel={show}
            questionnaires={props.ways.questionnaires}
          />
        ))}
      </div>
      {panel?.kind === 'skills' && <SkillsPanel onClose={close} />}
      {panel?.kind === 'notes' && <NotesPanel filter={panel.filter} at={panel.at} onClose={close} />}
    </div>
  );
}

function Head(props: Props & { readonly search: string; readonly onSearch: (text: string) => void }) {
  const { student } = props;
  return (
    <header className={css['head']}>
      <StudentPicture initials={student.initials} colour={student.colour} isSquare />
      <div className={css['who']}>
        <h1 className={css['name']}>{student.name}</h1>
        <p>
          {props.facts.map(fact => `${fact} · `)}
          <a href={props.ways.dashboard}>{LABELS.studentDashboard}</a>
        </p>
      </div>
      <div className={css['search']}>
        <SearchBox
          label={LABELS.searchLabel}
          placeholder={LABELS.search}
          clearLabel={LABELS.clearSearch}
          text={props.search}
          onType={props.onSearch}
        />
      </div>
    </header>
  );
}
