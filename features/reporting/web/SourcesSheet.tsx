import { readCourseName } from '../../../data-api/commentFacts.ts';
import { Box } from '../../../ui/Box.tsx';
import type { Desk } from '../model/desk.ts';
import { leftOffReport, onReport } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { Source } from '../model/sources.ts';
import { printedSources, screenSources } from '../model/sources.ts';
import { Chip } from './Chip.tsx';
import { Done } from './CommentNotes.tsx';
import css from './SourcesSheet.module.css';

/** CommentWho each part of this screen, and of the class's report, came from. `report`: its name. */
export function SourcesSheet(props: { readonly desk: Desk; readonly report: string; readonly onClose: () => void }) {
  const { desk, report, onClose } = props;
  const { parts, leftOff } = printedSources(desk);
  return (
    <Box title={LABELS.sources} wide={720} head={<Done onClose={onClose} />} onClose={onClose}>
      <Sources title={LABELS.onThisScreen} sources={screenSources(desk)} />
      <Sources title={onReport(readCourseName(desk.place.classId), report)} sources={parts} />
      {leftOff && (
        <p className={css['line']}>
          <strong>{LABELS.notOnReport}</strong>
          <span>{leftOffReport(leftOff)}</span>
        </p>
      )}
      <p className={css['line']}>
        <strong>{LABELS.neverPrinted}</strong>
        <span>{LABELS.neverPrintedWhat}</span>
      </p>
    </Box>
  );
}

const Sources = ({ title, sources }: { readonly title: string; readonly sources: readonly Source[] }) => (
  <section>
    <h3 className={css['title']}>{title}</h3>
    <ul className={css['list']}>
      {sources.map(({ part, from, who }) => (
        <li key={part} className={css['line']}>
          <strong>{part}</strong>
          <span>{from}</span>
          <Chip look={who === 'You' ? 'own' : 'plain'}>{who}</Chip>
        </li>
      ))}
    </ul>
  </section>
);
