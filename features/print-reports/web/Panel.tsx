import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import { count } from '../model/panel.ts';
import type { PartKey } from '../model/partList.ts';
import { FEEDBACK, PART_GROUPS, PARTS, SETUPS } from '../model/partList.ts';
import { canMove, changeCount, partsOff, partsOn, setupName } from '../model/setup.ts';
import css from './Panel.module.css';
import { panelActs } from './panelActs.ts';
import { PartIcon } from './PartIcon.tsx';
import type { Grip, PanelActs } from './PartRow.tsx';
import { OnOff, PartRow } from './PartRow.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';

interface Props extends PanelActs {
  readonly page: PrintReportsPage;
}

/** The parts of the report: which are on, in what order, and what is chosen in each. */
export function Panel(props: Props) {
  const { page } = props;
  const [folded, setFolded] = useState<readonly string[]>([LABELS.addPart]);
  const { setup, kind, scope } = page;
  const on = partsOn(setup, kind, scope);
  const off = partsOff(setup, kind, scope);
  const cards = FEEDBACK.filter(({ key }) => setup.feedback[key]).length;
  const section = (name: string, aside: string, children: ReactNode) => {
    const isFolded = folded.includes(name);
    const fold = () => setFolded(isFolded ? folded.filter(each => each !== name) : [...folded, name]);
    return (
      <section>
        <button type="button" className={css['section']} aria-expanded={!isFolded} onClick={fold}>
          <Icon name="chevron" />
          {name}
          <span>{aside}</span>
        </button>
        {!isFolded && children}
      </section>
    );
  };
  return (
    <div className={css['panel']}>
      <SetupMenu page={page} />
      <Scope page={page} />
      {section(LABELS.onTheReport, count(on.length, 'part', 'parts'), <OnTheReport {...props} on={on} />)}
      {section(LABELS.feedbackPages, cards ? `${cards} on` : 'None', <Feedback {...props} />)}
      {section(
        LABELS.addPart,
        off.length ? `${off.length} more` : 'None',
        off.length ? <Others {...props} off={off} /> : <p className={css['empty']}>{WORDS.allOn}</p>,
      )}
    </div>
  );
}

function SetupMenu({ page }: { readonly page: PrintReportsPage }) {
  const { setup } = page;
  return (
    <div className={css['setup']}>
      <ActionMenu
        label={`${LABELS.setup} ${setupName(setup)}`}
        actions={SETUPS.map(({ id, name, about }) => ({
          name,
          note: about,
          onChoose: () => panelActs(page, () => {}).startFrom(id),
        }))}
      >
        <span className={css['light']}>{LABELS.setup}</span>
        <b>{setupName(setup)}</b>
        <Icon name="chevronSmall" />
      </ActionMenu>
    </div>
  );
}

function Scope({ page }: { readonly page: PrintReportsPage }) {
  const { setup, shown, view, scope } = page;
  const student = view === 'one' ? shown : null;
  const own = student ? changeCount(setup, student.id) : 0;
  const whose = [
    { id: 'class', name: LABELS.wholeClass },
    ...(student ? [{ id: 'student', name: student.shortName }] : []),
  ];
  return (
    <>
      <div className={css['scope']}>
        {LABELS.changesApplyTo}
        <Segments
          label={LABELS.changesApplyTo}
          kind="toggles"
          isSmall
          segments={whose}
          chosen={scope ? 'student' : 'class'}
          onChoose={id => page.setIsForStudent(id === 'student')}
        />
      </div>
      {student && own > 0 && (
        <p className={css['own']}>
          {count(own, 'change', 'changes')} for {student.shortName} only ·{' '}
          <button type="button" onClick={() => panelActs(page, () => {}).useClassSetting()}>
            {LABELS.useClassSetting}
          </button>
        </p>
      )}
    </>
  );
}

/** Moves a part: `before` is the one it goes just above, null for the last place. */
type Move = (key: PartKey, before: PartKey | null, isByKey: boolean) => void;

/** A part's picture is held and moved up or down, or stepped with the arrow keys. */
function useGrip(movable: readonly PartKey[], move: Move, step: (key: PartKey, by: 1 | -1) => void) {
  const list = useRef<HTMLUListElement>(null);
  const [held, setHeld] = useState<{ readonly key: PartKey; readonly before: PartKey | null } | null>(null);
  /** The part whose top half the pointer is over. */
  const under = (y: number): PartKey | null =>
    movable.find(key => {
      const row = list.current?.querySelector(`[data-key="${key}"]`)?.getBoundingClientRect();
      return row && y < row.top + row.height / 2;
    }) ?? null;
  const grip = (key: PartKey): Grip => ({
    onKeyDown: event => {
      const by = { ArrowUp: -1 as const, ArrowDown: 1 as const }[event.key];
      if (!by) return;
      event.preventDefault();
      event.stopPropagation();
      step(key, by);
    },
    onPointerDown: event => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setHeld({ key, before: key });
    },
    onPointerMove: event => held && setHeld({ key, before: under(event.clientY) }),
    onPointerUp: () => {
      const after = movable[movable.indexOf(key) + 1] ?? null;
      if (held && held.before !== key && held.before !== after) move(key, held.before, false);
      setHeld(null);
    },
    onPointerCancel: () => setHeld(null),
  });
  const markOf = (key: PartKey) => (held?.key === key ? 'held' : held && held.before === key ? 'before' : undefined);
  return { list, grip, markOf };
}

/** The parts that are on, in print order. */
function OnTheReport(props: Props & { readonly on: readonly PartKey[] }) {
  const { page, on } = props;
  const movable = on.filter(key => canMove(page.setup, key));
  const { move, step } = panelActs(page, props.onSay);
  const { list, grip, markOf } = useGrip(movable, move, step);
  return (
    <ul ref={list} className={css['parts']}>
      {on.map(key => (
        <PartRow
          key={key}
          {...props}
          of={key}
          isOn
          grip={movable.includes(key) ? grip(key) : null}
          mark={markOf(key)}
        />
      ))}
    </ul>
  );
}

const Others = (props: Props & { readonly off: readonly PartKey[] }) =>
  PART_GROUPS.map(group => {
    const keys = props.off.filter(key => PARTS[key].group === group);
    return (
      keys.length > 0 && (
        <div key={group}>
          <h3 className={css['group']}>{group}</h3>
          <ul className={css['parts']}>
            {keys.map(key => (
              <PartRow key={key} {...props} of={key} isOn={false} grip={null} mark={undefined} />
            ))}
          </ul>
        </div>
      )
    );
  });

function Feedback(props: Props) {
  const { setup } = props.page;
  const { turnFeedback } = panelActs(props.page, props.onSay);
  return (
    <ul className={css['parts']}>
      {FEEDBACK.map(({ key, name }) => (
        <li key={key} onPointerEnter={() => props.onLight('feedback')} onPointerLeave={() => props.onLight(null)}>
          <div className={css['row']}>
            <span className={css['picture']} data-on={setup.feedback[key] || undefined}>
              <PartIcon of={key} />
            </span>
            <div className={css['named']}>
              <button type="button" title={WORDS.showTip} onClick={() => props.onFlash('feedback')}>
                {name}
              </button>
            </div>
            <OnOff name={name} isOn={setup.feedback[key]} onChange={to => turnFeedback(key, to)} />
          </div>
        </li>
      ))}
    </ul>
  );
}
