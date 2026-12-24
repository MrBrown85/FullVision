import { LABELS as SHARED } from '../../../ui/labels.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { useCopied } from '../../../ui/useCopied.ts';
import type { StudentFact, StudentTag } from '../model/header.ts';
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
              <Tag key={tag.kind + tag.code} says={tag} />
            ))}
          </div>
          {facts.length > 0 && (
            <div className={css['facts']}>
              {facts.map(fact => (
                <Fact key={fact.kind + fact.text} says={fact} />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={css['figures']}>
        <Owed name={SHARED.missing} titles={figures.missing} />
        <Owed name={SHARED.excused} titles={figures.excused} />
        <Owed name={SHARED.late} titles={figures.late} />
        {level && (
          <p className={css['grade']} style={{ color: level.level ? `var(--score-${level.level})` : 'var(--text-2)' }}>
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

const Tag = ({ says }: { readonly says: StudentTag }) => (
  <span className={css['tag']} data-kind={says.kind} title={says.tip || undefined}>
    {says.code && <b>{says.code}</b>} {says.words}
  </span>
);

function Fact({ says: { kind, text } }: { readonly says: StudentFact }) {
  if (kind === 'number') return <StudentNumber number={text} />;
  return <span title={kind === 'birthday' ? LABELS.birthday : undefined}>{text}</span>;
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
      <span role="status" className={css['heard']}>
        {isCopied && LABELS.copied}
      </span>
    </>
  );
}
