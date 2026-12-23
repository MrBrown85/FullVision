import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { keepPrinting, readKeptPrinting, readPrintedClass } from '../../../data-api/printGrades.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { Choices, ShownWork } from '../model/choices.ts';
import { firstChoices } from '../model/choices.ts';
import type { Sheet } from '../model/sheet.ts';
import { printSheet } from '../model/sheet.ts';
import css from './PrintGrades.module.css';
import { Settings } from './Settings.tsx';
import { SheetPage } from './SheetPage.tsx';

/** The browser's own print. The page takes the sheet's name while it prints: Save as PDF names the file from it. */
function print(fileName: string, onDone: () => void): void {
  const title = document.title;
  document.title = fileName;
  const done = () => {
    document.title = title;
    onDone();
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

/** Print Grades: what to print, beside a picture of each page as it will come out. */
export function PrintGrades(props: {
  readonly classId: ClassId;
  readonly shown: ShownWork;
  readonly onClose: () => void;
}) {
  const { classId, shown, onClose } = props;
  const [choices, setChoices] = useState(() => firstChoices(readKeptPrinting(classId), readClass(classId)));
  const [now, setNow] = useState(() => Date.now());
  const [isPrinted, setIsPrinted] = useState(false);
  const given = useDoor(() => readPrintedClass(classId, choices.scoresAs, choices.term));
  const sheet = printSheet(given, choices, shown, now);
  const isLegal = choices.paper === 'legal';
  const choose = (change: Partial<Choices>) => {
    setChoices({ ...choices, ...change });
    keepPrinting(classId, { ...choices, ...change });
  };
  const onPrint = () => {
    flushSync(() => setNow(Date.now()));
    // On Legal it stays open to ask how the pages came out (LegalPaper.tsx).
    print(sheet.fileName, isLegal ? () => setIsPrinted(true) : onClose);
  };
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              Print Grades
            </Heading>
            {given.className} {given.block}
          </header>
          <div className={css['body']}>
            <Picture sheet={sheet} />
            <Settings given={given} choices={choices} shown={shown} isPrinted={isPrinted} choose={choose} />
          </div>
          <footer className={css['foot']}>
            <p aria-live="polite">{sheet.summary}</p>
            <button type="button" className={css['cancel']} onClick={onClose}>
              {isPrinted ? 'Done' : 'Cancel'}
            </button>
            <button type="button" className={css['print']} disabled={!sheet.pages.length} onClick={onPrint}>
              {printWords(sheet.pages.length, isLegal)}
            </button>
          </footer>
        </Dialog>
      </Modal>
      {createPortal(<Paper sheet={sheet} />, document.body)}
    </ModalOverlay>
  );
}

const printWords = (pages: number, isLegal: boolean): string =>
  `${pages ? `Print ${pages} ${pages === 1 ? 'Page' : 'Pages'}` : 'Print'}${isLegal ? ' on Legal' : ''}`;

/** Every page, for the printer. The screen never shows it, and paper shows nothing else. */
const Paper = ({ sheet }: { readonly sheet: Sheet }) => (
  <div className={css['paper']}>
    {sheet.pages.map(page => (
      <SheetPage key={page.at} sheet={sheet} page={page} />
    ))}
  </div>
);

/** One page as it prints, with Previous and Next Page under it. */
function Picture({ sheet }: { readonly sheet: Sheet }) {
  const [turnedTo, setTurnedTo] = useState(0);
  const at = Math.min(turnedTo, Math.max(0, sheet.pages.length - 1));
  const page = sheet.pages[at];
  const arrow = (name: string, to: number) => (
    <button type="button" aria-label={name} disabled={!sheet.pages[to]} onClick={() => setTurnedTo(to)}>
      <Icon name="next" />
    </button>
  );
  return (
    <div className={css['picture']}>
      {page && (
        <div className={css['page']} data-paper={sheet.paper} aria-hidden>
          <SheetPage sheet={sheet} page={page} />
        </div>
      )}
      <div className={css['turn']}>
        {arrow('Previous Page', at - 1)}
        <span aria-live="polite">{page?.at ?? 'Nothing to Print'}</span>
        {arrow('Next Page', at + 1)}
      </div>
    </div>
  );
}
