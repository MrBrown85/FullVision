import type { AssessmentId } from '../../../data-api/ids.ts';
import { readHandedIn } from '../../../data-api/studentHandIns.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import css from './HandedIn.module.css';
import { Thumb, WritingThumb } from './Thumb.tsx';
import { useWays } from './ways.ts';

/** What the student handed in on a piece: its pages as small pictures, each of which opens the Grader, and what was typed
 * or linked. Nothing when nothing is in. */
export function HandedIn({ id, title }: { readonly id: AssessmentId; readonly title: string }) {
  const { classId, studentId, grade } = useWays();
  const work = useDoor(() => readHandedIn(classId, studentId, id));
  if (!work) return null;
  const { pages, writing, links } = work;
  const cell = { classId, studentId, assessmentId: id };
  const isEmpty = !pages.length && !writing.length && !links.length;
  return (
    <div className={css['work']} data-single={pages.length + Number(writing.length > 0) === 1 || undefined}>
      {isEmpty && <p className={css['paper']}>{LABELS.handedInOnPaper}</p>}
      {writing.length > 0 && (
        <button type="button" className={css['page']} onClick={event => grade(id, event.currentTarget)}>
          <WritingThumb lines={writing} label={LABELS.writing} />
        </button>
      )}
      {pages.map((page, at) => {
        const which = `Page ${at + 1} of ${pages.length}`;
        return (
          <button
            key={page.id}
            type="button"
            className={css['page']}
            aria-label={`${which}, open in the grader`}
            onClick={event => grade(id, event.currentTarget)}
          >
            <Thumb cell={cell} page={page} alt={`${which} of ${title}`} />
          </button>
        );
      })}
      {links.map(({ url, title: name }) => (
        <a key={url} className={css['link']} href={url} target="_blank" rel="noopener noreferrer">
          {name}
        </a>
      ))}
    </div>
  );
}
