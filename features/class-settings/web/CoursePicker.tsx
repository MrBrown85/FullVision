import type { ReactNode } from 'react';
import { useState } from 'react';
import type { BcCourse } from '../../../data-api/curriculum.ts';
import { readCourse, readCourses } from '../../../data-api/curriculum.ts';
import { SearchBox } from '../../../ui/SearchBox.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { courseCounts, findCourses } from '../model/courses.ts';
import { LABELS } from '../model/labels.ts';
import css from './CoursePicker.module.css';
import parts from './Parts.module.css';

const GRADES = ['8', '9', '10', '11', '12'].map(id => ({ id, name: `Grade ${id}` }));

/** A grade's BC courses to tick. A grade with many has a box to find one, and headings by subject. */
export function CoursePicker(props: {
  readonly grade: string;
  readonly picked: readonly string[];
  readonly onGrade: (grade: string) => void;
  readonly onPick: (picked: readonly string[]) => void;
  /** Over the courses. */
  readonly children?: ReactNode;
}) {
  const { grade, picked, onGrade, onPick } = props;
  const [find, setFind] = useState('');
  const { isLong, groups } = findCourses(readCourses(grade), find);
  const flip = (key: string, isOn: boolean) => onPick(isOn ? [...picked, key] : picked.filter(each => each !== key));
  return (
    <div className={parts['stack']}>
      {/* No wider than its choices. */}
      <div>
        <Segments
          label={LABELS.grade}
          kind="toggles"
          segments={GRADES}
          chosen={grade}
          onChoose={to => {
            setFind('');
            onGrade(to);
          }}
        />
      </div>
      {isLong && (
        <SearchBox
          label={LABELS.findCourse}
          placeholder={LABELS.findCourse}
          clearLabel={LABELS.clearSearch}
          text={find}
          onType={setFind}
        />
      )}
      {!find && props.children}
      {grade && !groups.length && <p className={parts['hint']}>{LABELS.noCourse}</p>}
      {groups.map(({ subject, courses }) => (
        <div key={subject} className={css['courses']}>
          {subject && <h3 className={css['subject']}>{subject}</h3>}
          {courses.map(course => (
            <Course key={course.key} course={course} isOn={picked.includes(course.key)} onFlip={flip} />
          ))}
        </div>
      ))}
    </div>
  );
}

const Course = (props: {
  readonly course: BcCourse;
  readonly isOn: boolean;
  readonly onFlip: (key: string, isOn: boolean) => void;
}) => (
  <label className={css['course']}>
    <input
      type="checkbox"
      checked={props.isOn}
      onChange={event => props.onFlip(props.course.key, event.target.checked)}
      onKeyDown={event => event.key === 'Enter' && event.currentTarget.click()}
    />
    <strong>{props.course.name}</strong>
    <span>{courseCounts(props.course)}</span>
  </label>
);

/** "2 courses selected · 41 competencies" */
export function picksSaid(picked: readonly string[]): string {
  const count = picked.reduce((sum, key) => sum + (readCourse(key)?.competencies ?? 0), 0);
  return `${picked.length} ${picked.length === 1 ? 'course' : 'courses'} selected · ${count} competencies`;
}
