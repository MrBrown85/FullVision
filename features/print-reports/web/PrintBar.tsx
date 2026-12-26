import { useState } from 'react';
import { Button, DialogTrigger, ListBox, ListBoxItem, Popover } from 'react-aria-components';
import { showReport } from '../../../data-api/reportComments.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import { picksName, ticked } from '../model/picking.ts';
import css from './PrintBar.module.css';
import type { PrintReportsPage } from './usePrintReports.ts';

interface Copies {
  readonly page: PrintReportsPage;
  /** What was printed of this report, the newest first. */
  readonly copies: readonly { readonly id: string; readonly name: string }[];
  /** The one on screen, '' for the reports as they are now. */
  readonly copy: string;
  readonly onCopy: (id: string) => void;
}

const ReportAndCopy = ({ page, copies, copy, onCopy }: Copies) => (
  <>
    <span title={WORDS.reportTip}>
      <Picker
        label={LABELS.report}
        choices={page.reports.map(({ number, name }) => ({ id: String(number), name }))}
        chosen={String(page.report)}
        onChoose={number => showReport(page.classId, Number(number))}
      />
    </span>
    {copies.length > 0 && (
      <span>
        <Picker
          label={LABELS.copy}
          choices={[{ id: '', name: LABELS.live }, ...copies]}
          chosen={copy}
          onChoose={onCopy}
        />
      </span>
    )}
  </>
);

/** What stands in Reporting's bar on this tab: whose reports, which report, and Print. */
export function PrintBar(
  props: Copies & {
    /** The panel, open over the pages on a narrow window. */
    readonly isPanelOpen: boolean;
    readonly onPanel: () => void;
    readonly onStep: (by: 1 | -1) => void;
    readonly onPrint: () => void;
  },
) {
  const { page, copy } = props;
  return (
    <>
      <span className={css['narrow']}>
        <StepButtons page={page} onStep={props.onStep} />
      </span>
      <Students page={page} />
      <ReportAndCopy {...props} />
      <span className={css['end']}>
        <button
          type="button"
          className={`${css['parts']} ${css['narrow']}`}
          aria-pressed={props.isPanelOpen}
          data-parts-button
          onClick={props.onPanel}
        >
          {LABELS.parts}
        </button>
        <button type="button" className={css['print']} data-print-button onClick={props.onPrint}>
          {copy ? LABELS.printCopy : LABELS.printReports}
        </button>
      </span>
    </>
  );
}

/** Previous and Next Student. The one pressed keeps the keyboard, so it can be pressed again. */
export function StepButtons(props: { readonly page: PrintReportsPage; readonly onStep: (by: 1 | -1) => void }) {
  const { page, onStep } = props;
  const arrow = (name: string, by: 1 | -1, isEnd: boolean) => (
    <button
      type="button"
      className={css['arrow']}
      aria-label={name}
      title={name}
      aria-disabled={isEnd}
      data-back={by < 0 || undefined}
      onClick={() => !isEnd && onStep(by)}
      onKeyDown={event => {
        const to = { ArrowLeft: -1 as const, ArrowRight: 1 as const }[event.key];
        if (!to || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        const others = event.currentTarget.parentElement?.querySelectorAll('button');
        others?.[to < 0 ? 0 : 1]?.focus();
        if (to < 0 ? page.previous : page.next) onStep(to);
      }}
    >
      <Icon name="next" />
    </button>
  );
  return (
    <span className={css['arrows']}>
      {arrow(LABELS.previousStudent, -1, !page.previous)}
      {arrow(LABELS.nextStudent, 1, !page.next)}
    </span>
  );
}

/** Whose reports print. The list stays open while students are ticked. */
function Students({ page: { students, picks, pick } }: { readonly page: PrintReportsPage }) {
  const [isOpen, setIsOpen] = useState(false);
  const ids = students.map(({ id }) => id);
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button className={css['students'] ?? ''} aria-label={`${LABELS.selectStudents}: ${picksName(students, picks)}`}>
        {picksName(students, picks)}
      </Button>
      <Popover className={css['list'] ?? ''} placement="bottom start" offset={4}>
        <div className={css['all']}>
          <button type="button" onClick={() => pick(null)}>
            {LABELS.selectAll}
          </button>
          <button type="button" onClick={() => pick([])}>
            {LABELS.deselectAll}
          </button>
        </div>
        <ListBox
          aria-label={LABELS.selectStudents}
          selectionMode="multiple"
          selectionBehavior="toggle"
          // Escape closes the list. Left to the list, it would untick everyone first.
          escapeKeyBehavior="none"
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- a list opens with the keyboard in it
          autoFocus
          selectedKeys={picks ?? ids}
          // A press ticks or unticks. With anyone ticked the list never calls onAction, so this is the only place to hear it.
          onSelectionChange={keys => {
            if (keys === 'all') return pick(null);
            const now = picks ?? ids;
            const pressed = ids.filter(id => keys.has(id) !== now.includes(id));
            pick(pressed.reduce((next, id) => ticked(ids, next, id), picks));
          }}
        >
          {students.map(({ id, name }) => (
            <ListBoxItem key={id} id={id} textValue={name} className={css['student'] ?? ''}>
              {name}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </DialogTrigger>
  );
}
