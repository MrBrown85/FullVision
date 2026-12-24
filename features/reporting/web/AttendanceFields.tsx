import { useId, useState } from 'react';
import type { Attendance, CommentPlace } from '../../../data-api/commentSaved.ts';
import { readAttendance } from '../../../data-api/commentSaved.ts';
import { readReports } from '../../../data-api/reportComments.ts';
import { setAttendance } from '../model/act.ts';
import { attendanceNote, totalTyped } from '../model/attendance.ts';
import { LABELS } from '../model/labels.ts';
import css from './AttendanceFields.module.css';
import { useWriting } from './writing.ts';

type Typed = Readonly<Record<'absences' | 'lates', string>>;
const typedOf = ({ absences, lates }: Attendance): Typed => ({
  absences: absences === null ? '' : String(absences),
  lates: lates === null ? '' : String(lates),
});

/** The two totals, copied from the teacher's own attendance. Neither is saved until both can be. */
export function AttendanceFields() {
  const { place, rows } = useWriting().desk;
  const saved = readAttendance(place);
  const [typing, setTyping] = useState<Typed | null>(null);
  const typed = typing ?? typedOf(saved);
  const type = (key: keyof Typed, text: string) => {
    const next = { ...typed, [key]: text };
    setTyping(next);
    save(place, next);
  };
  const isWrong = (key: keyof Typed) => totalTyped(typed[key]) === undefined;
  const note = attendanceNote(
    saved,
    readReports(place.classId),
    rows.some(({ step }) => step === 'attendance'),
  );
  const isBad = isWrong('absences') || isWrong('lates');
  const id = useId();
  const field = (key: keyof Typed, label: string) => (
    <label className={css['field']}>
      {label}
      <input
        className={css['total']}
        inputMode="numeric"
        title={`${label} ${LABELS.attendanceTip}`}
        aria-invalid={isWrong(key)}
        aria-describedby={id}
        data-low={note.low.includes(key) || undefined}
        value={typed[key]}
        onChange={event => type(key, event.target.value)}
        onBlur={() => !isBad && setTyping(null)}
      />
    </label>
  );
  return (
    <>
      {field('absences', LABELS.absent)}
      {field('lates', LABELS.timesLate)}
      <span id={id} className={css['note']} data-warns={isBad || note.low.length > 0 || undefined} aria-live="polite">
        {isBad ? LABELS.attendanceWrong : note.words}
      </span>
    </>
  );
}

function save(place: CommentPlace, { absences, lates }: Typed): void {
  const [absent, late] = [totalTyped(absences), totalTyped(lates)];
  if (absent !== undefined && late !== undefined) setAttendance(place, { absences: absent, lates: late });
}
