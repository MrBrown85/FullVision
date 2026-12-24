import { useState } from 'react';
import { flushSync } from 'react-dom';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { keepPrinting, readKeptPrinting, readPrintedClass } from '../../../data-api/printGrades.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picture, print, PrintBox } from '../../../ui/PrintBox.tsx';
import type { PrintChoices, ShownWork } from '../model/choices.ts';
import { firstChoices } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import type { Sheet } from '../model/sheet.ts';
import { printSheet } from '../model/sheet.ts';
import { printWords } from '../model/words.ts';
import css from './PrintGrades.module.css';
import { Settings } from './Settings.tsx';
import { SheetPage } from './SheetPage.tsx';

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
  const choose = (change: Partial<PrintChoices>) => {
    setChoices({ ...choices, ...change });
    keepPrinting(classId, { ...choices, ...change });
  };
  const onPrint = () => {
    flushSync(() => setNow(Date.now()));
    // On Legal it stays open to ask how the pages came out (LegalPaper.tsx).
    print(sheet.fileName, isLegal ? () => setIsPrinted(true) : onClose);
  };
  return (
    <PrintBox
      title={LABELS.printGrades}
      about={`${given.className} ${given.block}`}
      picture={<Pages sheet={sheet} />}
      settings={<Settings given={given} choices={choices} shown={shown} isPrinted={isPrinted} choose={choose} />}
      foot={sheet.summary}
      printWords={printWords(sheet)}
      cancelWords={isPrinted ? 'Done' : 'Cancel'}
      isOff={!sheet.pages.length}
      paper={sheet.pages.map(page => (
        <SheetPage key={page.at} sheet={sheet} page={page} />
      ))}
      onPrint={onPrint}
      onClose={onClose}
    />
  );
}

function Pages({ sheet }: { readonly sheet: Sheet }) {
  const [turnedTo, setTurnedTo] = useState(0);
  const at = Math.min(turnedTo, Math.max(0, sheet.pages.length - 1));
  const page = sheet.pages[at];
  return (
    <Picture
      page={
        page && (
          <div className={css['page']} data-paper={sheet.paper} aria-hidden>
            <SheetPage sheet={sheet} page={page} />
          </div>
        )
      }
      at={at}
      count={sheet.pages.length}
      words={page?.at ?? LABELS.nothingToPrint}
      onTurn={setTurnedTo}
    />
  );
}
