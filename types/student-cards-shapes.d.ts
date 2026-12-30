// Shapes for teacher/student-cards.ts, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** One student's answer from makeStudentCards (or 'unanswered', this file's word for a request that got none). */
interface StudentCardMade {
  enrollment_id: string;
  result: string;
  card_id?: string;
  code?: string;
  password?: string;
  seq?: number;
  works_until?: string | null;
}
