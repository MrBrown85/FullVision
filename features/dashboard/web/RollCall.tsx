import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { keepClassChoice, readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { RollMark, RollName, RollShown } from '../model/rollCall.ts';
import { gradeFrom, readRollShown } from '../model/rollCall.ts';
import type { InboxActs } from './inboxActs.ts';
import { NotInMenu } from './NotInMenu.tsx';
import css from './RollCall.module.css';
import { useCounted } from './useCounted.ts';

declare module 'react' {
  interface CSSProperties {
    '--rows'?: string;
  }
}

/** The whole class for one assessment, read down the columns, in class-list order. */
export function RollCall(props: { readonly classId: ClassId; readonly across: number; readonly acts: InboxActs }) {
  const { classId, across, acts } = props;
  const choice = useDoor(() => readClassChoice('inbox-rollpiece', classId));
  const roll = useCounted(() => readRollShown(classId), classId, choice);
  const [only, setOnly] = useState<{ readonly mark: RollMark; readonly in: AssessmentId } | null>(null);
  if (!roll.now) return <p className={css['nothing']}>{LABELS.nothingTaking}</p>;
  const { id } = roll.now;
  // The students picked out are of the assessment they were picked on, while there are any.
  const mark = only?.in === id && roll.names.some(name => name.mark === only.mark) ? only.mark : null;
  const pick = (next: AssessmentId) => {
    setOnly(null);
    keepClassChoice('inbox-rollpiece', classId, next);
  };
  return (
    <div className={css['roll']}>
      <Bar
        roll={roll}
        mark={mark}
        onPick={pick}
        onMark={next => setOnly(next === mark ? null : { mark: next, in: id })}
      />
      <Names key={id} classId={classId} roll={roll} mark={mark} across={across} acts={acts} />
    </div>
  );
}

const KEYS = [
  { mark: 'toGrade', name: LABELS.toGrade },
  { mark: 'returned', name: LABELS.returned },
  { mark: 'notIn', name: LABELS.notIn },
] as const;

function Bar(props: {
  readonly roll: RollShown;
  readonly mark: RollMark | null;
  readonly onPick: (id: AssessmentId) => void;
  readonly onMark: (mark: RollMark) => void;
}) {
  const { roll, mark, onPick, onMark } = props;
  const { now, newer, older, assessments, counts } = roll;
  if (!now) return null;
  return (
    <div className={css['bar']}>
      <Step to={newer} label={LABELS.previous} way="newer" onPick={onPick} />
      <ChoiceMenu
        label={`${LABELS.assessment}: ${now.title}`}
        placement="bottom start"
        isLarge
        isBoxed
        choices={assessments.map(each => ({
          id: each.id,
          name: each.toGrade ? `${each.title} · ${each.toGrade} ${LABELS.toGrade}` : each.title,
        }))}
        chosen={now.id}
        onChoose={onPick}
      >
        <span className={css['title']}>{now.title}</span>
        <Icon name="chevron" />
      </ChoiceMenu>
      <Step to={older} label={LABELS.next} way="older" onPick={onPick} />
      <div className={css['keys']} role="group" aria-label={LABELS.pickOut}>
        {KEYS.filter(key => counts[key.mark]).map(key => (
          <button
            key={key.mark}
            type="button"
            className={css['key']}
            aria-pressed={mark === key.mark}
            onClick={() => onMark(key.mark)}
          >
            <Mark is={key.mark} /> {counts[key.mark]} {key.name}
          </button>
        ))}
      </div>
    </div>
  );
}

const Step = (props: {
  readonly to: AssessmentId | null;
  readonly label: string;
  readonly way: 'newer' | 'older';
  readonly onPick: (id: AssessmentId) => void;
}) => (
  <button
    type="button"
    className={css['step']}
    aria-label={props.label}
    aria-disabled={!props.to}
    data-way={props.way}
    onClick={() => props.to && props.onPick(props.to)}
  >
    <Icon name="next" />
  </button>
);

const Mark = ({ is }: { readonly is: RollMark }) => (
  <span className={css['mark']} data-is={is} aria-hidden="true">
    {is === 'returned' && <Icon name="check" />}
  </span>
);

/** Four columns, or as many as are 132 px across. */
const columnsIn = (across: number): number => Math.max(2, Math.min(4, Math.floor((across + 10) / 142)));

/** Which name an arrow, Home or End goes to. The names run down the columns. */
function nameAt(key: string, at: number, count: number, rows: number): number | null {
  const by: Readonly<Record<string, number>> = {
    ArrowDown: at + 1,
    ArrowUp: at - 1,
    ArrowRight: at + rows,
    ArrowLeft: at - rows,
    Home: 0,
    End: count - 1,
  };
  const to = by[key];
  return to === undefined || to < 0 || to >= count ? null : to;
}

function Names(props: {
  readonly classId: ClassId;
  readonly roll: RollShown;
  readonly mark: RollMark | null;
  readonly across: number;
  readonly acts: InboxActs;
}) {
  const { classId, roll, mark, across, acts } = props;
  const list = useRef<HTMLUListElement>(null);
  const [stop, setStop] = useState<StudentId | null>(null);
  const { names, now } = roll;
  if (!now) return null;
  const columns = columnsIn(across);
  const rows = Math.max(1, Math.ceil(names.length / columns));
  const first = names.find(({ id }) => id === stop)?.id ?? names[0]?.id;
  const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const buttons = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = buttons.findIndex(button => button === event.target);
    const to = at < 0 ? null : nameAt(event.key, at, buttons.length, rows);
    if (to === null) return;
    event.preventDefault();
    buttons[to]?.focus();
  };
  return (
    <ul
      ref={list}
      className={css['names']}
      style={{ '--columns': String(columns), '--rows': String(rows) }}
      aria-label={`${now.title}: the class, in class-list order`}
    >
      {names.map(name => (
        <li key={name.id} data-dim={(mark && name.mark !== mark) || undefined}>
          <Name
            name={name}
            isStop={name.id === first}
            onFocus={() => setStop(name.id)}
            onKeyDown={onKey}
            onGrade={from => acts.grade(gradeFrom(classId, now.id, name.id), from)}
            onPaper={() => acts.markOnPaper(now.id, name.id)}
          />
        </li>
      ))}
    </ul>
  );
}

function Name(props: {
  readonly name: RollName;
  /** The one the Tab key stops on. */
  readonly isStop: boolean;
  readonly onFocus: () => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  readonly onGrade: (from: HTMLElement) => void;
  readonly onPaper: () => void;
}) {
  const { name, isStop, onFocus, onKeyDown, onGrade, onPaper } = props;
  const words = (
    <>
      <Mark is={name.mark} />
      <span className={css['who']}>{name.name}</span>
    </>
  );
  const shared = { className: css['name'], tabIndex: isStop ? 0 : -1, onFocus, onKeyDown };
  if (name.mark === 'notIn')
    return (
      <NotInMenu {...shared} mark="notIn" spoken={name.spoken} onPaper={onPaper} onScan={onGrade}>
        {words}
      </NotInMenu>
    );
  return (
    <button
      type="button"
      {...shared}
      data-mark={name.mark}
      aria-label={name.spoken}
      title={name.spoken}
      onClick={event => onGrade(event.currentTarget)}
    >
      {words}
    </button>
  );
}
