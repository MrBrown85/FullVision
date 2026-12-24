import { VisuallyHidden } from 'react-aria-components';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { useCopied } from '../../../ui/useCopied.ts';
import { LABELS } from '../model/labels.ts';
import type { StudentPageShown } from '../model/page.ts';
import css from './Header.module.css';
import { Owed } from './Owed.tsx';

/** Who the student is, the work they owe, their grade, and Write Comments. */
export function Header(props: { readonly shown: StudentPageShown; readonly commentsPage: string }) {
  const { student, tags, facts, figures } = props.shown;
  const { level, letter } = figures;
  return (
    <header className={css['header']}>
      <div className={css['person']}>
        <StudentPicture initials={student.initials} colour={student.colour} isLarge />
        <div className={css['who']}>
          <div className={css['names']}>
            <h1 className={css['name']}>{student.name}</h1>
            {tags.map(tag => (
              <span key={tag.kind + tag.code} className={css['tag']} data-kind={tag.kind} title={tag.tip || undefined}>
                {tag.code && <b>{tag.code}</b>} {tag.words}
              </span>
            ))}
          </div>
          <div className={css['facts']}>
            {facts.map(({ kind, text }) =>
              kind === 'number' ? (
                <StudentNumber key={kind} number={text} />
              ) : (
                <span key={kind + text} title={kind === 'birthday' ? LABELS.birthday : undefined}>
                  {text}
                </span>
              ),
            )}
          </div>
        </div>
      </div>
      <div className={css['figures']}>
        <Owed key={student.id} name={SHARED.missing} titles={figures.missing} />
        <Owed name={SHARED.excused} titles={figures.excused} />
        <Owed name={SHARED.late} titles={figures.late} />
        {level && (
          <p className={css['grade']} style={{ color: level.level ? `var(--score-${level.level})` : 'var(--border)' }}>
            <b>{level.text}</b> {level.word}
          </p>
        )}
        {letter && (
          <p className={css['grade']} data-letter>
            <b>{letter.text}</b> {letter.percent}
          </p>
        )}
        <a className={css['comments']} href={props.commentsPage}>
          {LABELS.writeComments}
        </a>
      </div>
    </header>
  );
}

/** A click copies it, and says so for a moment. */
function StudentNumber({ number }: { readonly number: string }) {
  const [isCopied, copy] = useCopied(number);
  return (
    <>
      <button
        type="button"
        className={css['number']}
        title={LABELS.copyNumber}
        aria-label={isCopied ? LABELS.copied : `${LABELS.number} ${number}, ${LABELS.copy}`}
        onClick={copy}
      >
        {isCopied ? LABELS.copied : number}
      </button>
      <VisuallyHidden role="status">{isCopied && LABELS.copied}</VisuallyHidden>
    </>
  );
}
