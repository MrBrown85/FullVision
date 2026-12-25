import { useEffect, useState } from 'react';
import type { DeletedRubric } from '../../../data-api/deletedRubrics.ts';
import { deleteRubricForever, readDeletedRubrics, restoreRubric } from '../../../data-api/deletedRubrics.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { DeletedWork } from '../../../data-api/recentlyDeleted.ts';
import { deleteForever, readDeleted, restoreDeleted } from '../../../data-api/recentlyDeleted.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { DeleteQuestion } from '../model/deleting.ts';
import { askForever, askRubricForever } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import css from './DeletedBox.module.css';
import { usePage } from './pageContext.ts';

/** An assessment or a rubric in the list, and what can be done with it. */
interface Line {
  readonly id: string;
  readonly title: string;
  readonly about: string;
  readonly deletedAt: string;
  readonly restore: () => Promise<unknown>;
  /** Null for a rubric that an assessment in the list needs. */
  readonly forever: { readonly question: DeleteQuestion; readonly remove: () => Promise<void> } | null;
}

const workLine = (classId: ClassId, work: DeletedWork): Line => ({
  ...work,
  about: `Deleted ${work.day} · ${work.left}`,
  restore: () => restoreDeleted(classId, work.id),
  forever: { question: askForever(work), remove: () => deleteForever(classId, work) },
});

const rubricLine = (classId: ClassId, rubric: DeletedRubric): Line => ({
  ...rubric,
  about: `${LABELS.rubric} · Deleted ${rubric.day} · ${rubric.left}`,
  restore: () => restoreRubric(classId, rubric.id),
  forever: rubric.isNeeded
    ? null
    : { question: askRubricForever(rubric), remove: () => deleteRubricForever(classId, rubric) },
});

/** Newest first. Null without a connection. */
async function readLines(classId: ClassId): Promise<readonly Line[] | null> {
  const work = await readDeleted(classId);
  const rubrics = work && (await readDeletedRubrics(classId));
  if (!rubrics) return null;
  const lines = [...work.map(each => workLine(classId, each)), ...rubrics.map(each => rubricLine(classId, each))];
  return lines.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** The list, read as it opens and again after each change: what else can go may have changed with it. */
function useLines(classId: ClassId) {
  const [lines, setLines] = useState<readonly Line[] | 'offline' | null>(null);
  const [times, setTimes] = useState(0);
  useEffect(() => {
    let isOpen = true;
    const show = (read: readonly Line[] | null) => isOpen && setLines(read ?? 'offline');
    readLines(classId).then(show, () => show(null));
    return () => {
      isOpen = false;
    };
  }, [classId, times]);
  const change = async (line: Line, go: () => Promise<unknown>) => {
    setLines(now => (now && now !== 'offline' ? now.filter(each => each !== line) : now));
    await go();
    setTimes(now => now + 1);
  };
  return { lines, change };
}

/** Recently Deleted: what was deleted in the last 30 days, newest first, with Restore and Delete Forever. */
export function DeletedBox({ onClose }: { readonly onClose: () => void }) {
  const { classId } = usePage();
  const { box, ask } = useQuestion();
  const { lines, change } = useLines(classId);
  const remove = async (line: Line) => {
    const { forever } = line;
    if (forever && (await ask(forever.question))) await change(line, forever.remove);
  };
  return (
    <Box title={LABELS.recentlyDeleted} wide={520} onClose={onClose}>
      <div className={css['list']} aria-live="polite">
        {lines === null && <p>{LABELS.loading}</p>}
        {lines === 'offline' && <p>{LABELS.deletedOffline}</p>}
        {lines !== null && !lines.length && <p>{LABELS.nothingDeleted}</p>}
        {lines !== null &&
          lines !== 'offline' &&
          lines.map(line => (
            <Row
              key={line.id}
              line={line}
              onRestore={() => void change(line, line.restore).catch(reportError)}
              onRemove={() => void remove(line).catch(reportError)}
            />
          ))}
      </div>
      <Foot>
        <button type="button" className={css['done']} onClick={onClose}>
          {LABELS.doneButton}
        </button>
      </Foot>
      {box}
    </Box>
  );
}

function Row(props: { readonly line: Line; readonly onRestore: () => void; readonly onRemove: () => void }) {
  const { title, about, forever } = props.line;
  return (
    <div className={css['row']}>
      <span className={css['what']}>
        <b>{title}</b>
        <span>{about}</span>
      </span>
      {forever && (
        <button
          type="button"
          className={css['forever']}
          aria-label={`${LABELS.deleteForever}: ${title}`}
          onClick={props.onRemove}
        >
          {LABELS.deleteForever}
        </button>
      )}
      <button type="button" className={css['restore']} onClick={props.onRestore}>
        {LABELS.restore}
      </button>
    </div>
  );
}
