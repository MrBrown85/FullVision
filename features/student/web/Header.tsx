import { useEffect, useState } from 'react';
import type { StudentHeader } from '../../../data-api/studentPage.ts';
import type { Student } from '../../../data-api/students.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { designationTip } from '../model/header.ts';
import css from './Header.module.css';

/** Who the student is, the work they owe, their grade, and Write Comments. */
export function Header(props: {
  readonly student: Student;
  readonly header: StudentHeader;
  readonly commentsPage: string;
}) {
  const { student, header } = props;
  const { birthday, level, letter } = header;
  const facts = [
    student.pronouns && <span key="pronouns">{student.pronouns}</span>,
    student.number && <StudentNumber key={student.number} number={student.number} />,
    birthday && (
      <span key="birthday" title="Birthday">
        {birthday}
      </span>
    ),
  ].filter(Boolean);
  return (
    <header className={css['header']}>
      <StudentPicture initials={student.initials} colour={student.colour} isLarge />
      <div className={css['who']}>
        <div className={css['names']}>
          <h1 className={css['name']}>{student.name}</h1>
          <Tags of={header.designations} />
        </div>
        {facts.length > 0 && <div className={css['facts']}>{facts}</div>}
      </div>
      <Owed name="Missing" titles={header.missing} />
      <Owed name="Excused" titles={header.excused} />
      <Owed name="Late" titles={header.late} />
      {level && (
        <p className={css['level']} data-level={level.level}>
          <b>{level.text}</b> {level.word}
        </p>
      )}
      {letter && (
        <p className={css['letter']}>
          <b>{letter.text}</b> {letter.percent}
        </p>
      )}
      <a className={css['comments']} href={props.commentsPage}>
        Write Comments
      </a>
    </header>
  );
}

function Tags({ of }: { readonly of: StudentHeader['designations'] }) {
  return (
    <>
      {of.map(each => (
        <span key={each.code} className={css['tag']} data-low={each.isLowIncidence} title={designationTip(each)}>
          <b>{each.code}</b> {each.name}
        </span>
      ))}
      {of.some(({ needsIep }) => needsIep) && <span className={css['iep']}>IEP</span>}
      {of.some(({ isModified }) => isModified) && <span className={css['modified']}>Modified</span>}
    </>
  );
}

/** How much of their work is this, if any. The titles are under the pointer. */
function Owed({ name, titles }: { readonly name: string; readonly titles: readonly string[] }) {
  if (!titles.length) return null;
  return (
    <p className={css['owed']} data-status={name} title={titles.join('\n')}>
      <b>{titles.length}</b> {name}
    </p>
  );
}

/** A click copies it, and says so for a moment. */
function StudentNumber({ number }: { readonly number: string }) {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => setIsCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [isCopied]);
  const copy = () => {
    // Where the browser won't, the number is still there to read.
    navigator.clipboard.writeText(number).then(
      () => setIsCopied(true),
      () => null,
    );
  };
  return (
    <button
      type="button"
      className={css['number']}
      title="Copy student number"
      aria-label={isCopied ? 'Copied!' : `Student number ${number}, copy`}
      onClick={copy}
    >
      {isCopied ? 'Copied!' : number}
    </button>
  );
}
