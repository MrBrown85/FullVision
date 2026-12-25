import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import type { FitLine } from '../model/fit.ts';
import { LABELS } from '../model/labels.ts';
import type { ReportsView, Zoom } from '../model/zoom.ts';
import { zoomChoices, zoomFrom, zoomName, zoomStep } from '../model/zoom.ts';
import css from './CanvasHead.module.css';
import { StepButtons } from './PrintBar.tsx';
import type { PrintReportsPage } from './usePrintReports.ts';

const VIEWS = [
  { id: 'one', name: LABELS.oneStudent },
  { id: 'all', name: LABELS.everyone },
] as const;
const PAPERS = [
  { id: 'letter', name: LABELS.letter },
  { id: 'legal', name: LABELS.legal },
] as const;

/** The line above the pages: how they will print, and how they are shown. */
export function CanvasHead(props: {
  readonly page: PrintReportsPage;
  readonly line: FitLine | null;
  /** In place of the line and the paper, while a printed copy shows. */
  readonly copyPaper: string;
  readonly zoom: Zoom;
  readonly scale: number;
  readonly setZoom: (zoom: Zoom) => void;
  readonly onView: (view: ReportsView) => void;
  readonly onStep: (by: 1 | -1) => void;
  readonly isHidden: boolean;
  readonly onHide: () => void;
}) {
  const { page, line, copyPaper } = props;
  return (
    <div className={css['head']}>
      {page.view === 'one' && (
        <span className={css['steps']}>
          <StepButtons page={page} onStep={props.onStep} />
        </span>
      )}
      <p className={css['line']} aria-live="polite">
        {copyPaper || line?.words}
        {!copyPaper && line?.tooLong && <span className={css['over']}> · {line.tooLong}</span>}
      </p>
      <div className={css['tools']}>
        <ZoomControl {...props} view={page.view} />
        {!copyPaper && <PaperSwitch page={page} />}
        <Segments
          label={LABELS.view}
          kind="toggles"
          isSmall
          segments={VIEWS}
          chosen={page.view}
          onChoose={props.onView}
        />
        <button type="button" className={css['panels']} onClick={props.onHide}>
          {props.isHidden ? LABELS.showPanels : LABELS.hidePanels}
        </button>
      </div>
    </div>
  );
}

const PaperSwitch = ({ page }: { readonly page: PrintReportsPage }) => (
  <Segments
    label={LABELS.paper}
    kind="toggles"
    isSmall
    segments={PAPERS}
    chosen={page.paper}
    onChoose={page.setPaper}
  />
);

function ZoomControl(props: {
  readonly view: ReportsView;
  readonly zoom: Zoom;
  readonly scale: number;
  readonly setZoom: (zoom: Zoom) => void;
}) {
  const { view, zoom, scale, setZoom } = props;
  const step = (name: string, sign: string, by: 1 | -1) => {
    const to = zoomStep(scale, view, by);
    return (
      <button type="button" aria-label={name} title={name} disabled={to === null} onClick={() => to && setZoom(to)}>
        {sign}
      </button>
    );
  };
  return (
    <div className={css['zoom']} role="group" aria-label={LABELS.zoom}>
      {step(LABELS.zoomOut, '−', -1)}
      <ChoiceMenu
        label={`${LABELS.zoom}: ${zoomName(zoom)}`}
        choices={zoomChoices(view)}
        chosen={String(zoom)}
        onChoose={id => setZoom(zoomFrom(id, view))}
        placement="bottom end"
      >
        <span className={css['now']}>{zoomName(zoom)}</span>
        <Icon name="chevronSmall" />
      </ChoiceMenu>
      {step(LABELS.zoomIn, '+', 1)}
    </div>
  );
}
