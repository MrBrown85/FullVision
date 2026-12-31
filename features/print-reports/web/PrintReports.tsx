import type { ReactNode, RefObject } from 'react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Copy } from '../../../data-api/reportCopies.ts';
import { Nothing } from '../../../ui/Nothing.tsx';
import hidden from '../../../ui/Hidden.module.css';
import { said as saidOf } from '../model/beforePrinting.ts';
import { fitLine } from '../model/fit.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import type { ReportsView } from '../model/zoom.ts';
import { partsOff, nameOf as partName } from '../model/setup.ts';
import { CanvasHead } from './CanvasHead.tsx';
import { CommentEditor, CommentQuestion } from './CommentOnPage.tsx';
import { OnPageContext } from './onPage.ts';
import { Everyone, OneStudent, Pane } from './Pages.tsx';
import { Panel } from './Panel.tsx';
import { PartOnPage } from './PartOnPage.tsx';
import css from './PrintReports.module.css';
import type { Comments } from './useComments.ts';
import type { PageTools } from './usePageTools.tsx';
import { usePageTools } from './usePageTools.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';
import { CopyShown } from './PrintedCopy.tsx';
import { Told } from './Told.tsx';
import { Warned } from './Warned.tsx';
import { useZoom } from './useZoom.ts';

interface Props {
  readonly page: PrintReportsPage;
  readonly comments: Comments;
  /** The printed copy on screen, in place of the reports as they are now. */
  readonly copy: Copy | null;
  readonly onCloseCopy: () => void;
  /** On a narrow window the panel opens over the pages. */
  readonly isPanelOpen: boolean;
  readonly isHidden: boolean;
  readonly onHide: () => void;
  readonly onStep: (by: 1 | -1) => void;
  readonly onView: (view: ReportsView) => void;
  /** Opens Write Comments on a student. */
  readonly onWrite: (id: StudentId) => void;
}

/** Print Reports: the class's reports as they will print, with the panel of parts beside them. */
export function PrintReports(props: Props) {
  const { page, comments } = props;
  const { shown, told } = page;
  const pane = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState('');
  const tools = usePageTools(page, comments, pane, setSaid);
  const nextWithout = useNextWithout(page);
  return (
    <div className={css['page']}>
      {!props.isHidden && <Beside {...props} tools={tools} onSay={setSaid} first={nextWithout(null)} />}
      <Canvas {...props} pane={pane} tools={tools}>
        {shown && !props.copy && comments.editing && (
          <CommentEditor
            key={shown.id}
            pane={pane}
            comments={comments}
            student={shown}
            onNext={goNext(comments, nextWithout(shown.id))}
          />
        )}
        {shown && !props.copy && comments.asking && (
          <CommentQuestion key={shown.id} pane={pane} comments={comments} student={shown} />
        )}
      </Canvas>
      {tools.boxes}
      <p className={hidden['heard']} role="status">
        {said}
      </p>
      {told && !tools.isInBox && <Told page={page} told={told} />}
    </div>
  );
}

/** The panel of parts, beside the pages. */
function Beside(
  props: Props & {
    readonly tools: PageTools;
    readonly onSay: (words: string) => void;
    /** The first student with no comment. */
    readonly first: StudentId | null;
  },
) {
  const { page, comments, copy, tools, first } = props;
  /** What it does on the page itself, it does on the reports as they are now: a copy can't be changed. */
  const onNow =
    <Asked extends readonly unknown[]>(act: (...asked: Asked) => void) =>
    (...asked: Asked) => {
      if (copy) flushSync(props.onCloseCopy);
      act(...asked);
    };
  return (
    <div className={css['panel']} data-open={props.isPanelOpen || undefined}>
      <Panel
        page={page}
        onFlash={onNow(tools.find)}
        onLight={tools.light}
        onSay={props.onSay}
        onWriteThem={onNow(() => first && comments.edit(first, true))}
        onChoose={onNow(tools.choose)}
        onWords={onNow(tools.editWords)}
      />
    </div>
  );
}

/** The pages, under how they will print. */
function Canvas(
  props: Props & {
    readonly pane: RefObject<HTMLDivElement | null>;
    readonly tools: PageTools;
    /** What opens over the pages. */
    readonly children: ReactNode;
  },
) {
  const { page, copy, pane } = props;
  const { view, shown } = page;
  const one = shown && page.filled.get(shown.id);
  const zoom = useZoom(pane, view, copy?.paper ?? page.paper, one?.sides.length ?? 2);
  return (
    <div className={css['canvas']}>
      <CanvasHead
        page={page}
        line={lineOf(page)}
        copyPaper={paperOf(copy)}
        {...zoom}
        onView={props.onView}
        onStep={props.onStep}
        isHidden={props.isHidden}
        onHide={props.onHide}
      />
      {!copy && <BeforePrinting page={page} onWrite={props.onWrite} />}
      <CanvasPages {...props} zoom={zoom}>
        {props.children}
      </CanvasPages>
    </div>
  );
}

/** What the teacher should know of those picked before pressing Print. The Print box says it again, of those it prints. */
function BeforePrinting({ page, onWrite }: Pick<Props, 'page' | 'onWrite'>) {
  const said = page.isWhole && page.hasGrades ? saidOf(page.picked, page.hear) : [];
  if (!said.length) return null;
  return (
    <div className={css['before']} role="status">
      <Warned said={said} onWrite={onWrite} />
    </div>
  );
}

/** What is under that line: the pages, or why there are none. */
export function CanvasPages(props: {
  readonly page: PrintReportsPage;
  readonly copy: Copy | null;
  readonly pane: RefObject<HTMLDivElement | null>;
  readonly tools: PageTools;
  readonly zoom: ReturnType<typeof useZoom>;
  readonly children: ReactNode;
}) {
  const { page, copy, pane, tools, zoom } = props;
  const { view, shown } = page;
  const one = shown && page.filled.get(shown.id);
  return (
    <Pane at={pane}>
      {copy ? (
        <CopyShown copy={copy} student={view === 'one' ? (shown?.id ?? null) : null} {...zoom} />
      ) : !page.picked.length || !page.filled.size || !page.hasGrades ? (
        <NoPages page={page} />
      ) : view === 'all' ? (
        <Everyone page={page} scale={zoom.scale} isWholeClass={zoom.zoom === 'class'} />
      ) : (
        one && (
          <OnPageContext value={tools.onPage}>
            {page.scope && <ForOne page={page} />}
            {tools.hasTip && <Tip onClose={tools.closeTip} />}
            <OneStudent page={page} of={one} {...zoom} Frame={PartOnPage} />
            <Strip page={page} tools={tools} />
          </OnPageContext>
        )
      )}
      {props.children}
    </Pane>
  );
}

const paperOf = (copy: Copy | null) => (copy ? (copy.paper === 'legal' ? WORDS.loadLegal : WORDS.loadLetter) : '');

export const lineOf = ({ students, filled, view, shown }: PrintReportsPage) => {
  const nameOf = (id: StudentId) => students.find(each => each.id === id)?.name ?? '';
  const fits = [...filled.values()].map(({ fit }) => fit);
  return fitLine(fits, students.length, view === 'one' ? shown : null, nameOf);
};

export const goNext = ({ editing, edit }: Comments, next: StudentId | null) =>
  editing?.isFromWrite && next ? () => edit(next, true) : null;

/** The next student with no comment by last name, round to the top. Null when nobody else is without one. */
export const useNextWithout = (page: PrintReportsPage) => (after: StudentId | null) => {
  const at = page.students.findIndex(({ id }) => id === after);
  const order = [...page.students.slice(at + 1), ...page.students.slice(0, Math.max(0, at))];
  return order.find(({ id }) => page.filled.get(id)?.fit.hasNoComment)?.id ?? null;
};

function NoPages({ page }: { readonly page: PrintReportsPage }) {
  if (page.students.length > 0 && !page.picked.length) return <Nothing title={WORDS.nobody} onTryAgain={null} />;
  if (page.state === 'failed')
    return <Nothing title={LABELS.notLoaded} hint={WORDS.notLoadedHint} onTryAgain={() => location.reload()} />;
  if (page.state === 'coming' && page.students.length > 0) return <Nothing title={WORDS.loading} onTryAgain={null} />;
  return <Nothing title={WORDS.noData} hint={WORDS.noDataHint} onTryAgain={null} />;
}

const ForOne = ({ page }: { readonly page: PrintReportsPage }) => (
  <p className={css['forOne']} role="status">
    Parts and rows you switch off now apply to <b>{page.shown?.shortName}</b> only. {WORDS.scopeNote}{' '}
    <button type="button" onClick={() => page.setIsForStudent(false)}>
      {LABELS.backToClass}
    </button>
  </p>
);

const Tip = ({ onClose }: { readonly onClose: () => void }) => (
  <p className={css['forOne']} role="status">
    {WORDS.wordsTip}{' '}
    <button type="button" onClick={onClose}>
      {LABELS.gotIt}
    </button>
  </p>
);

/** Under the pages: each part that is off. */
function Strip({ page, tools }: { readonly page: PrintReportsPage; readonly tools: PageTools }) {
  const { setup, kind, scope } = page;
  const off = partsOff(setup, kind, scope);
  if (!off.length) return null;
  return (
    <div className={css['strip']} role="group" aria-label={WORDS.addToReport}>
      <span>{WORDS.addToReport}</span>
      {off.map(key => (
        <button key={key} type="button" onClick={() => tools.add(key)}>
          + {partName(key, kind)}
        </button>
      ))}
    </div>
  );
}
