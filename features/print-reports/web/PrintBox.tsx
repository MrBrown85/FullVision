import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { StudentId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { sheetsLine } from '../model/fit.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import type { ToPrint, Who } from '../model/printing.ts';
import { printWords, warnings, whoChoices } from '../model/printing.ts';
import { chosen, setupName } from '../model/setup.ts';
import { sideHeight } from '../model/sides.ts';
import { DraftsQuestion } from './DraftsQuestion.tsx';
import { LegalSteps } from './LegalPaper.tsx';
import css from './PrintBox.module.css';
import { Side } from './ReportSheets.tsx';
import type { Filled, PrintReportsPage } from './usePrintReports.ts';
import type { Printing } from './usePrinting.tsx';

const NAMES = [
  { id: 'preferred', name: LABELS.preferredName },
  { id: 'first', name: LABELS.firstName },
] as const;
const PAPERS = [
  { id: 'letter', name: LABELS.letter },
  { id: 'legal', name: LABELS.legal },
] as const;

/** Print Reports: whose, on what paper, beside a picture of each page as it will come out. */
export function PrintBox(props: {
  readonly page: PrintReportsPage;
  readonly printing: Printing;
  /** Opens Write Comments on a student. */
  readonly onWrite: (id: StudentId) => void;
}) {
  const { page, printing, onWrite } = props;
  const { students, isCounting, isWaiting, close, print } = printing;
  const filled = students.flatMap(({ id }) => page.filled.get(id) ?? []);
  const pages = filled.reduce((sum, { sides }) => sum + sides.length, 0);
  const line = `${sheetsLine(filled.map(({ fit }) => fit.sheets))} · 2-sided, flip on long edge`;
  const about = filled[0]?.report.feedback.about ?? '';
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={close}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              {LABELS.printReports}
            </Heading>
            {about}
          </header>
          <div className={css['body']}>
            <Picture key={printing.who} page={page} filled={isCounting ? [] : filled} />
            <Settings page={page} printing={printing} onWrite={onWrite} />
          </div>
          <footer className={css['foot']}>
            <p aria-live="polite">{isCounting ? WORDS.counting : line}</p>
            <button type="button" className={css['cancel']} onClick={close}>
              {LABELS.cancel}
            </button>
            <button type="button" className={css['print']} disabled={isCounting || isWaiting || !pages} onClick={print}>
              {printWords(isCounting ? 0 : pages, page.paper === 'legal')}
            </button>
          </footer>
        </Dialog>
      </Modal>
      {createPortal(<Paper page={page} printing={printing} />, document.body)}
      {printing.asked && <DraftsQuestion drafts={printing.asked} onAnswer={printing.answer} />}
      {printing.question}
    </ModalOverlay>
  );
}

/** Every page of everyone picked, for the printer: the screen never shows it, and paper shows only those who print. A copy
 * is kept from it, and it is what tells whose report has changed. */
export const Paper = ({
  page,
  printing,
}: {
  readonly page: PrintReportsPage;
  readonly printing: Pick<Printing, 'paper' | 'onPaper'>;
}) => (
  <div className={css['paper']} ref={printing.paper} data-paper-reports>
    {page.inOrder.map(({ id }) => {
      const of = page.filled.get(id);
      return (
        of && (
          <div
            key={id}
            data-student={id}
            data-prints={printing.onPaper.some(student => student.id === id) || undefined}
          >
            {of.sides.map((_, at) => (
              <Side key={at} {...of} at={at} size={page.paper} />
            ))}
          </div>
        )
      );
    })}
  </div>
);

/** One page as it prints, with Previous and Next Page under it. */
function Picture({ page, filled }: { readonly page: PrintReportsPage; readonly filled: readonly Filled[] }) {
  const [turnedTo, setTurnedTo] = useState(0);
  const pages = filled.flatMap(of => of.sides.map((_, at) => ({ of, at })));
  const now = Math.min(turnedTo, Math.max(0, pages.length - 1));
  const shown = pages[now];
  const scale = 400 / sideHeight(page.paper);
  const arrow = (name: string, to: number) => (
    <button type="button" aria-label={name} disabled={!pages[to]} onClick={() => setTurnedTo(to)}>
      <Icon name="next" />
    </button>
  );
  return (
    <div className={css['picture']}>
      <div className={css['page']} data-paper-size={page.paper} aria-hidden>
        <div style={{ transform: `scale(${scale})` }}>
          {shown && <Side {...shown.of} at={shown.at} size={page.paper} />}
        </div>
      </div>
      <div className={css['turn']}>
        {arrow(LABELS.previousPage, now - 1)}
        <span aria-live="polite">{shown && `Page ${now + 1} of ${pages.length}`}</span>
        {arrow(LABELS.nextPage, now + 1)}
      </div>
    </div>
  );
}

function Settings(props: {
  readonly page: PrintReportsPage;
  readonly printing: Printing;
  readonly onWrite: (id: StudentId) => void;
}) {
  const { page, printing, onWrite } = props;
  const { from, who, setWho, setName, hasFailed } = printing;
  const rows = useRef<HTMLDivElement>(null);
  // The keyboard starts on Which Students.
  useEffect(() => rows.current?.querySelector('select')?.focus({ preventScroll: true }), []);
  const name = chosen(page.setup, 'header', 'name') === 'first' ? 'first' : 'preferred';
  return (
    <div className={css['settings']}>
      {hasFailed && (
        <p className={css['failed']} role="alert">
          {WORDS.notReturned}
        </p>
      )}
      <BeforeYouPrint page={page} students={printing.students} onWrite={onWrite} />
      <Part name={LABELS.whatToPrint}>
        <Row name={LABELS.reportSetup}>
          <b>{setupName(page.setup)}</b>
        </Row>
      </Part>
      <div ref={rows}>
        <Part name={LABELS.students}>
          <Row name={LABELS.whichStudents}>
            <Picker<Who>
              label={LABELS.whichStudents}
              isSmall
              choices={whoChoices(from)}
              chosen={who}
              onChoose={setWho}
            />
          </Row>
          <Row name={LABELS.name}>
            <Choice label={LABELS.name} segments={NAMES} chosen={name} onChoose={setName} />
          </Row>
        </Part>
      </div>
      <PaperPart page={page} />
      {page.paper === 'legal' && <LegalSteps lead={WORDS.changeToLegal} />}
    </div>
  );
}

/** One of two. Left and Right change it too, and the keyboard goes with the choice. */
function Choice<Id extends string>(props: {
  readonly label: string;
  readonly segments: readonly { readonly id: Id; readonly name: string }[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
}) {
  const { segments, chosen: now, onChoose } = props;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const at = segments.findIndex(({ id }) => id === now) + (by ?? 0);
    const next = segments[at];
    if (!by || !next) return;
    event.preventDefault();
    onChoose(next.id);
    event.currentTarget.querySelectorAll('button')[at]?.focus();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- each choice is a button; the arrows are a short way
    <div onKeyDown={onKeyDown}>
      <Segments {...props} kind="toggles" />
    </div>
  );
}

const PaperPart = ({ page }: { readonly page: PrintReportsPage }) => (
  <Part name={LABELS.page}>
    <Row name={LABELS.paper}>
      <Choice label={LABELS.paper} segments={PAPERS} chosen={page.paper} onChoose={page.setPaper} />
    </Row>
  </Part>
);

/** Who has no comment or no attendance, and whose report doesn't fit. */
function BeforeYouPrint(props: {
  readonly page: PrintReportsPage;
  readonly students: readonly ToPrint[];
  readonly onWrite: (id: StudentId) => void;
}) {
  const fits = new Map([...props.page.filled].map(([id, { fit }]) => [id, fit]));
  const said = warnings(props.students, fits);
  if (!said.length) return null;
  return (
    <div className={css['before']}>
      <b>{LABELS.beforeYouPrint}</b>
      {said.map(({ words, fix }) => (
        <p key={words}>
          {words}{' '}
          {fix && (
            <button type="button" onClick={() => props.onWrite(fix.first)}>
              {fix.name}
            </button>
          )}
        </p>
      ))}
    </div>
  );
}

const Part = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <section>
    <h3 className={css['name']}>{name}</h3>
    <div className={css['rows']}>{children}</div>
  </section>
);

const Row = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <div className={css['row']}>
    {name}
    {children}
  </div>
);
