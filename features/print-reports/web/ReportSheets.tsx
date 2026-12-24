import type { ReactNode } from 'react';
import type { PrintedPart, StudentReport } from '../model/report.ts';
import type { FilledSide, PaperPiece, PaperSize } from '../model/sides.ts';
import { GAP, MARGIN, sideHeight, WIDTH } from '../model/sides.ts';
import { Card, cardCount } from './Cards.tsx';
import cards from './Cards.module.css';
import { Reflection, Response } from './FormParts.tsx';
import { PartTitle } from './Handles.tsx';
import { Categories, CourseGrade, Standings } from './GradeParts.tsx';
import parts from './Parts.module.css';
import type { Cut } from './pieces.ts';
import { WHOLE } from './pieces.ts';
import {
  Attendance,
  Comment,
  Habits,
  Legend,
  LetterheadPart,
  OwnText,
  OwnWordsPart,
  ProgressPart,
  SignIn,
  Steps,
} from './SaidParts.tsx';
import css from './Sheets.module.css';
import { WorkList } from './WorkList.tsx';

function Drawn({ part, cut }: { readonly part: PrintedPart; readonly cut: Cut }) {
  switch (part.kind) {
    case 'letterhead':
      return <LetterheadPart part={part} />;
    case 'standings':
      return <Standings part={part} cut={cut} />;
    case 'legend':
      return <Legend part={part} />;
    case 'assessments':
      return <WorkList part={part} cut={cut} />;
    case 'categories':
      return <Categories part={part} />;
    case 'grade':
      return <CourseGrade part={part} />;
    case 'attendance':
      return <Attendance part={part} />;
    case 'progress':
      return <ProgressPart part={part} />;
    case 'steps':
      return <Steps part={part} />;
    case 'comment':
      return <Comment part={part} cut={cut} />;
    case 'own words':
      return <OwnWordsPart part={part} />;
    case 'blank words':
      return <BlankWords part={part} />;
    case 'habits':
      return <Habits part={part} cut={cut} />;
    case 'reflection':
      return <Reflection part={part} cut={cut} />;
    case 'text':
      return <OwnText part={part} cut={cut} />;
    case 'student page':
      return <SignIn part={part} />;
    case 'response':
      return <Response part={part} />;
  }
}

const LINES_EACH = [0, 1];

/** A Core Competency form with nothing on it but its lines. */
function BlankWords({ part }: { readonly part: Extract<PrintedPart, { kind: 'blank words' }> }) {
  const line = (label: string, i = 0) => (
    <p key={`${label}${i}`} className={parts['field']}>
      {i === 0 && label}
      <i />
    </p>
  );
  return (
    <div>
      <div className={parts['ruled']}>
        <PartTitle of={part.key} title={part.title} />
      </div>
      <p className={parts['intro']}>{part.called}, describe one example from this term for each Core Competency.</p>
      <div className={parts['stacked']}>
        {['Communication:', 'Thinking:', 'Personal and Social:'].map(label => LINES_EACH.map(i => line(label, i)))}
        {part.hasGoal && line('My goal for next term:')}
      </div>
    </div>
  );
}

/** What stands round a part on the page: in One Student, the ways to change it. On paper, nothing. */
export type FrameOfPart = (props: {
  readonly part: PrintedPart;
  /** Where a long part starts. */
  readonly isFirst: boolean;
  readonly children: ReactNode;
}) => ReactNode;

const Bare: FrameOfPart = ({ children }) => children;

const Block = (props: { readonly part: PrintedPart; readonly cut: Cut; readonly Frame: FrameOfPart }) => {
  const { part, cut, Frame } = props;
  return (
    <section
      className={parts['part']}
      data-block
      data-part={part.key}
      data-foot={(part.kind === 'response' && part.isAtFoot) || undefined}
      data-halves={(part.kind === 'assessments' && part.isTwoColumns) || undefined}
    >
      <Frame part={part} isFirst={cut.from === 0}>
        <Drawn part={part} cut={cut} />
      </Frame>
    </section>
  );
};

const Line = ({ report }: { readonly report: StudentReport }) => (
  <p className={parts['class']} data-line>
    {report.continuedLine}
  </p>
);

const PageHead = (props: { readonly report: StudentReport; readonly page: number; readonly of: number }) => (
  <header className={cards['head']} data-page-head>
    <p>
      <b>{props.report.name}</b> · {props.report.feedback.about}
    </p>
    <p>
      Page {props.page} of {props.of}
    </p>
  </header>
);

/** One student's report, whole, as wide as it prints: what readSides.ts measures. A list side by side is one column here,
 * as wide as one of its two. */
export const ReportToMeasure = ({ report }: { readonly report: StudentReport }) => (
  <div>
    <article className={css['ink']} style={{ width: WIDTH - 2 * MARGIN.side }} data-report>
      <Line report={report} />
      {report.parts.map(part => (
        <Block key={part.key} part={part} cut={WHOLE} Frame={Bare} />
      ))}
      <PageHead report={report} page={88} of={88} />
      <div className={cards['column']}>
        {Array.from({ length: cardCount(report.feedback) }, (_, at) => (
          <Card key={at} feedback={report.feedback} at={at} cut={WHOLE} type={undefined} />
        ))}
      </div>
    </article>
  </div>
);

interface SideProps {
  readonly report: StudentReport;
  readonly sides: readonly FilledSide[];
  readonly at: number;
  readonly size: PaperSize;
  /** The type of each card's rubric (readSides.ts). */
  readonly types: readonly number[];
  readonly Frame?: FrameOfPart;
}

/** One side as it prints. */
export function Side({ report, sides, at, size, types, Frame = Bare }: SideProps) {
  const side = sides[at];
  if (!side) return null;
  const drawn = ({ block, from, to, turn }: PaperPiece) => {
    const part = report.parts[block];
    return part && <Block key={part.key} part={part} cut={{ from, to, turn }} Frame={Frame} />;
  };
  const column = (pieces: readonly PaperPiece[]) => (
    <div className={cards['column']}>
      {pieces.map(({ block, from, to }) => (
        <Card key={block} feedback={report.feedback} at={block} cut={{ from, to }} type={types[block]} />
      ))}
    </div>
  );
  const foot = side.foot === null ? undefined : report.parts[side.foot];
  const count = sides.filter(({ kind }) => kind !== 'blank').length;
  return (
    <article className={`${css['ink']} ${css['side']}`} style={sideStyle(size)} data-paper={size} data-kind={side.kind}>
      {side.kind === 'blank' && <p className={css['blank']}>This side is left blank.</p>}
      {side.kind === 'feedback' ? (
        <>
          <PageHead report={report} page={at + 1} of={count} />
          <div className={cards['columns']}>
            {column(side.pieces)}
            {column(side.right)}
          </div>
        </>
      ) : (
        <>
          {at > 0 && side.kind !== 'blank' && <Line report={report} />}
          {side.pieces.map(drawn)}
          {foot && (
            <div className={css['foot']}>
              <Block part={foot} cut={WHOLE} Frame={Frame} />
            </div>
          )}
        </>
      )}
    </article>
  );
}

const sideStyle = (size: PaperSize) => ({
  width: WIDTH,
  height: sideHeight(size),
  padding: `${MARGIN.top}px ${MARGIN.side}px ${MARGIN.foot}px`,
  gap: GAP,
});
