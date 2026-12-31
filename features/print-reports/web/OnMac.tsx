// Print Reports inside the Mac app (ios/TeacherDesk/…/PrintReports): the web's own pages, with all that can be done on
// them, in a web view. The app draws the bar, the panel and the boxes round them from what this tells it (mac/state.ts),
// and asks for what they do by name. The data under it is a copy of the engine's, which does all the saving
// (data-api/passOn.ts).
import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import type { CommentDraft, PrintPageState, ReportsAsked } from '../mac/state.ts';
import type { Picks } from '../model/picking.ts';
import { ticked } from '../model/picking.ts';
import { zoomFrom } from '../model/zoom.ts';
import { draftAt, keepDraft } from './commentDrafts.ts';
import { CommentEditor, CommentQuestion } from './CommentOnPage.tsx';
import type { BoxOpened, BoxPrinting, Doing } from './macDoing.ts';
import { boxDoing, panelDoing } from './macDoing.ts';
import { boxShown, choosingShown, stateOf } from './macState.ts';
import { Paper } from './PrintBox.tsx';
import { CopyPaper, useOpened } from './PrintedCopy.tsx';
import css from './PrintReports.module.css';
import { CanvasPages, goNext, useNextWithout } from './PrintReports.tsx';
import type { Comments } from './useComments.ts';
import { useComments } from './useComments.ts';
import type { PageTools } from './usePageTools.tsx';
import { usePageTools } from './usePageTools.tsx';
import { besideCopy, showIn } from './usePrint.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';
import { usePrintReports } from './usePrintReports.ts';
import type { PrintedBefore } from './usePrinting.tsx';
import { useWho } from './usePrinting.tsx';
import { useZoom } from './useZoom.ts';

export interface OnMacProps {
  readonly classId: ClassId;
  readonly asked: ReportsAsked;
  readonly tell: (state: PrintPageState) => void;
  /** Gives the app what it can ask for, as it now is. */
  readonly onDoing: (doing: Doing) => void;
  /** Gives it the way to open a printed copy, null to go back to the reports as they are now. */
  readonly onCopies: (show: (copy: Copy | null) => void) => void;
}

/** The Mac app doesn't tell whom its Gradebook shows as IE, so nothing is said of F there. */
const NOBODY: ReadonlySet<StudentId> = new Set();

/** The page, with the printed copy that is open on it. */
function useMacPage(classId: ClassId, asked: ReportsAsked, onCopies: OnMacProps['onCopies']) {
  const [picks, pick] = useState<Picks>(asked.picks);
  const now = usePrintReports(classId, { picks, pick, found: asked.found, gradebookIe: NOBODY });
  const comments = useComments(now);
  const { copy, put, close } = useOpened(now, opened => showIn(now, opened));
  onCopies(opened => (opened ? put(opened) : close()));
  return { page: besideCopy(now, { copy, close }), comments, copy, close };
}

export function OnMac({ classId, asked, tell, onDoing, onCopies }: OnMacProps) {
  const { page, comments, copy, close } = useMacPage(classId, asked, onCopies);
  const pane = useRef<HTMLDivElement>(null);
  const [said, say] = useState('');
  const [elsewhere, setElsewhere] = useState('');
  const others = { hasOthers: asked.hasOthers, open: setElsewhere };
  const tools = usePageTools(page, comments, pane, say, others);
  const [box, setBox] = useState<BoxOpened | null>(null);
  const { view, shown } = page;
  const one = shown && page.filled.get(shown.id);
  const zoom = useZoom(pane, view, copy?.paper ?? page.paper, one?.sides.length ?? 2);
  const printing = useBox(page, box);
  const state = stateOf(page, zoom, {
    copyId: copy?.id ?? '',
    said,
    elsewhere,
    choosing: tools.isInBox ? choosingShown(page) : null,
    report: page.report,
    drafts: draftsOf(page),
    box: box && boxShown(page, printing),
  });
  useTelling(state, tell);

  const nextWithout = useNextWithout(page);
  onDoing({
    ...panelDoing(page, say, onNow(tools, copy && close)),
    ...boxDoing(page, printing, { mayPrint: comments.mayPrint, setBox }),
    ...pagesDoing(page, comments, say),
    zoom: id => zoom.setZoom(zoomFrom(id ?? '', view)),
    writeThem: () => {
      if (copy) flushSync(close);
      const first = nextWithout(null);
      if (first) comments.edit(first, true);
    },
    closeElsewhere: () => setElsewhere(''),
  });
  return (
    <div className={css['page']}>
      <div className={css['canvas']}>
        <CanvasPages page={page} copy={copy} pane={pane} tools={tools} zoom={zoom}>
          {!copy && <OverPages page={page} comments={comments} pane={pane} />}
        </CanvasPages>
      </div>
      {tools.boxes}
      {box && <Paper page={page} printing={{ paper: printing.paper, onPaper: printing.students }} />}
      {copy && <CopyPaper copy={copy} />}
    </div>
  );
}

/** The comment being typed over, or asked about, on the page itself. */
function OverPages(props: {
  readonly page: PrintReportsPage;
  readonly comments: Comments;
  readonly pane: RefObject<HTMLDivElement | null>;
}) {
  const { page, comments, pane } = props;
  const nextWithout = useNextWithout(page);
  const { shown } = page;
  if (!shown) return null;
  return (
    <>
      {comments.editing && (
        <CommentEditor
          key={shown.id}
          pane={pane}
          comments={comments}
          student={shown}
          onNext={goNext(comments, nextWithout(shown.id))}
        />
      )}
      {comments.asking && <CommentQuestion key={shown.id} pane={pane} comments={comments} student={shown} />}
    </>
  );
}

/** What the panel does on the page itself, it does on the reports as they are now: a copy can't be changed. */
function onNow(tools: PageTools, close: (() => void) | null): PageTools {
  if (!close) return tools;
  return {
    ...tools,
    find: part => {
      flushSync(close);
      tools.find(part);
    },
    choose: () => {
      flushSync(close);
      tools.choose();
    },
    editWords: key => {
      flushSync(close);
      tools.editWords(key);
    },
  };
}

/** The comments typed over and not saved in this report. The app keeps them once this page is gone, and gives them back
 * (`keepAgain`). */
const draftsOf = ({ classId, report, students }: PrintReportsPage): readonly CommentDraft[] =>
  students.flatMap(({ id }) => {
    const draft = draftAt({ classId, report, studentId: id });
    return draft ? [{ studentId: id, ...draft }] : [];
  });

/** Before the page is first drawn. */
export function keepAgain(classId: ClassId, report: number, drafts: readonly CommentDraft[]): void {
  for (const { studentId, words, base } of drafts) keepDraft({ classId, report, studentId }, { words, base });
}

/** Tells the app only what is new to it. */
function useTelling(state: PrintPageState, tell: (state: PrintPageState) => void): void {
  const text = JSON.stringify(state);
  const send = useEffectEvent(() => tell(state));
  useEffect(() => send(), [text]);
}

const NEVER: PrintedBefore = { before: {}, last: '' };

function useBox(page: PrintReportsPage, box: BoxOpened | null): BoxPrinting {
  const paper = useRef<HTMLDivElement>(null);
  return { ...useWho(page, paper, box ?? NEVER, box?.opened ?? null, box !== null), paper };
}

/** Whose reports, and how they show. Nothing unsaved is walked away from without a question. */
function pagesDoing(page: PrintReportsPage, comments: Comments, say: (words: string) => void): Doing {
  const ids = page.students.map(({ id }) => id);
  const withStudent = (does: (id: StudentId) => void) => (asked?: string) => {
    const id = ids.find(each => each === asked);
    if (id) does(id);
  };
  return {
    step: by => {
      const to = by === '1' ? page.next : page.previous;
      if (to) comments.before(() => page.show(to));
    },
    /** A name in the class list picks that student. Words typed over a comment stay with theirs, unsaved. */
    pickOnly: withStudent(id => page.pick([id])),
    tick: withStudent(id => page.pick(ticked(ids, page.picks, id))),
    pickAll: () => page.pick(null),
    pickNobody: () => page.pick([]),
    view: next => page.setView(next === 'all' ? 'all' : 'one'),
    paper: size => page.setPaper(size === 'legal' ? 'legal' : 'letter'),
    undo: () => page.told?.undo(),
    forget: () => page.forget(),
    undoLast: () => {
      const words = page.undoLast();
      if (words !== null) say(`Undid: ${words}`);
    },
  };
}
