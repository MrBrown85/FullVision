import { useEffect, useEffectEvent, useState } from 'react';
import { fileNameFrom } from '../../../data-api/fileName.ts';
import type { AssessmentId, ChangeId, ClassId } from '../../../data-api/ids.ts';
import type { PrintedWork } from '../../../data-api/printable.ts';
import { keepRubricPrinting, readKeptRubricPrinting, readPrintable } from '../../../data-api/printable.ts';
import { readPrintableRubric, readPrintedWork } from '../../../data-api/printable.ts';
import type { DraftsLeftOut, PrintedStudent } from '../../../data-api/rubricPrints.ts';
import { markPrinted, readDraftsLeftOut, readPrints, returnLeftOut } from '../../../data-api/rubricPrints.ts';
import type { Sheet } from '../../../data-api/rubricSheets.ts';
import { readBlankRubric, readBlankSheet, readSheets } from '../../../data-api/rubricSheets.ts';
import { loadLevelWords } from '../../../data-api/rubricShown.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { print as printPage, PrintBox } from '../../../ui/PrintBox.tsx';
import type { PrintAsked, RubricChoices } from '../model/choices.ts';
import { chosenStudents, firstChoices, mayBePrinted, SIZES } from '../model/choices.ts';
import { LABELS } from '../model/labels.ts';
import { fileParts, footWords, markedWords, printButton } from '../model/words.ts';
import type { DraftsAnswer } from './Drafts.tsx';
import { Drafts } from './Drafts.tsx';
import { Pages } from './Pages.tsx';
import { SheetPaper } from './RubricSheet.tsx';
import { Settings } from './Settings.tsx';
import { useFit } from './useFit.ts';

interface Props {
  readonly classId: ClassId;
  readonly asked: PrintAsked;
  /** The students were marked as printed, which can be undone. */
  readonly onPrinted: (words: string, change: ChangeId) => void;
  readonly onClose: () => void;
}

/** The sheets that will print. */
function useSheets(classId: ClassId, asked: PrintAsked, choices: RubricChoices, students: readonly PrintedStudent[]) {
  const { assessmentId, isBlank, copies, name } = choices;
  const ids = chosenStudents(choices, students).map(({ id }) => id);
  const completed = useDoor(() => (!isBlank && assessmentId ? readSheets(classId, assessmentId, ids, name) : NONE));
  const blank = useDoor(() =>
    assessmentId ? readBlankSheet(classId, assessmentId) : asked.rubricId && readBlankRubric(classId, asked.rubricId),
  );
  if (!isBlank) return completed;
  return blank ? Array.from({ length: copies }, () => blank) : NONE;
}
const NONE: readonly Sheet[] = [];

const studentsOf = (classId: ClassId) => (assessmentId: AssessmentId) => readPrints(classId, assessmentId);

/** Print Rubrics, or Print Scores for points and Complete or Incomplete: what to print, beside each page as it will come
    out. One box, wherever it is opened from. */
export function PrintRubrics(props: Props) {
  const { classId, asked } = props;
  const page = usePrinting(props);
  const { printable, choices, choose, sheets, students, draftsFirst } = page;
  const { paper, fit } = useFit(choices.size, JSON.stringify([sheets, choices.include]));
  if (!printable) return null;
  const { size, include, isBlank } = choices;
  const text = SIZES[size].text * fit.scale;
  const pages = inPages(sheets, SIZES[size].perPage).map((of, at) => (
    <SheetPaper key={at} sheets={of} size={size} text={text} include={include} />
  ));
  return (
    <>
      <PrintBox
        title={printable.kind === 'rubric' ? LABELS.printRubrics : LABELS.printScores}
        about={printable.about}
        picture={<Pages pages={pages} size={size} />}
        settings={
          <Settings
            classId={classId}
            printable={printable}
            choices={choices}
            choose={choose}
            students={students}
            uses={page.uses}
            one={asked.studentId}
            studentsFor={studentsOf(classId)}
          />
        }
        foot={draftsFirst.failed || footWords(sheets.length, isBlank, printable.kind, fit)}
        printWords={printButton(pages.length)}
        cancelWords={LABELS.cancel}
        isOff={!sheets.length}
        paper={
          <div ref={paper} lang="en">
            {pages}
          </div>
        }
        onPrint={draftsFirst.ask}
        measuresPaper
        onClose={props.onClose}
      />
      {draftsFirst.drafts && (
        <Drafts drafts={draftsFirst.drafts} title={printable.title} onAnswer={draftsFirst.answer} />
      )}
    </>
  );
}

function usePrinting({ classId, asked, onPrinted, onClose }: Props) {
  const readFrom = (assessmentId: AssessmentId | null) =>
    assessmentId
      ? readPrintable(classId, assessmentId)
      : asked.rubricId && readPrintableRubric(classId, asked.rubricId);
  const rubricId = asked.rubricId ?? (readFrom(asked.assessmentId) || null)?.rubricId ?? null;
  const uses = useDoor(() => (rubricId && !asked.onlyBlank ? readPrintedWork(classId, rubricId) : NO_WORK));
  const [choices, setChoices] = useState(() =>
    firstChoices(asked, readKeptRubricPrinting(), uses, studentsOf(classId)),
  );
  const { assessmentId } = choices;
  const printable = useDoor(() => readFrom(assessmentId) || null);
  const students = useDoor(() => (assessmentId ? readPrints(classId, assessmentId) : NOBODY));
  const sheets = useSheets(classId, asked, choices, students);
  useEffect(() => void loadLevelWords().catch(() => undefined), []);
  const print = useNow(() => {
    if (!printable) return;
    printPage(fileNameFrom(fileParts(classId, printable, sheets, choices.isBlank)), () => {
      const ids = chosenStudents(choices, students).map(({ id }) => id);
      const isMarked = printable.kind === 'rubric' && !choices.isBlank && assessmentId;
      const marked = isMarked ? markPrinted(classId, assessmentId, ids) : null;
      onClose();
      if (marked) onPrinted(markedWords(marked.count), marked.change);
    });
  });
  const draftsFirst = useDrafts(classId, choices, students, print);
  const choose = (to: RubricChoices) => {
    setChoices(to);
    draftsFirst.forget();
    keepRubricPrinting({ size: to.ownSize, name: to.name, include: to.include });
  };
  return { printable, uses, choices, choose, students, sheets, draftsFirst };
}
const NO_WORK: readonly PrintedWork[] = [];
const NOBODY: readonly PrintedStudent[] = [];

/** Runs once the page has been drawn again, so what prints is what was just returned. */
function useNow(run: () => void): () => void {
  const [asks, setAsks] = useState(0);
  const go = useEffectEvent(run);
  useEffect(() => {
    if (asks) go();
  }, [asks]);
  return () => setTimeout(() => setAsks(was => was + 1));
}

/** In a class that holds grades, Print asks first about any draft it would leave out. */
function useDrafts(classId: ClassId, choices: RubricChoices, students: readonly PrintedStudent[], onReady: () => void) {
  const { assessmentId, isBlank } = choices;
  const [drafts, setDrafts] = useState<DraftsLeftOut | null>(null);
  const [failed, setFailed] = useState('');
  return {
    drafts,
    failed,
    forget: () => setFailed(''),
    ask: () => {
      const ids = mayBePrinted(choices, students);
      const found = assessmentId && !isBlank ? readDraftsLeftOut(classId, assessmentId, ids) : null;
      if (found) setDrafts(found);
      else onReady();
    },
    answer: (answer: DraftsAnswer) => {
      setDrafts(null);
      if (answer === 'cancel' || !drafts || !assessmentId) return;
      const isReady = answer === 'without' || returnLeftOut(classId, assessmentId, drafts);
      if (isReady) onReady();
      else setFailed(LABELS.returnFailed);
    },
  };
}

function inPages(sheets: readonly Sheet[], perPage: number): readonly (readonly Sheet[])[] {
  return Array.from({ length: Math.ceil(sheets.length / perPage) }, (_, at) =>
    sheets.slice(at * perPage, (at + 1) * perPage),
  );
}
