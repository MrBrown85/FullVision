import type { RowId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { GraderTold } from '../model/act.ts';
import { backQuestion, rejoined, separated } from '../model/group.ts';
import type { GraderPlace } from '../model/queue.ts';
import type { GraderQuestion } from '../model/returning.ts';
import { rowBackQuestion, rowRejoined, rowSeparated } from '../model/rowBack.ts';

const agrees = async (ask: Ask, question: GraderQuestion | null): Promise<boolean> => !question || ask(question);

/** Taking one student of a group apart, on the whole piece or on one row, and back. Put `question` on the page. */
export function useSeparating(props: {
  readonly place: GraderPlace;
  readonly title: string;
  readonly leave: () => void;
  readonly open: (to: StudentId) => void;
  readonly tell: (told: GraderTold | null) => void;
}) {
  const { place, title, leave, open, tell } = props;
  const { box: question, ask } = useQuestion();
  const cellOf = (studentId: StudentId): Cell => ({
    classId: place.classId,
    assessmentId: place.assessmentId,
    studentId,
  });
  const back = async (asks: GraderQuestion | null, go: () => GraderTold | null) => {
    if (await agrees(ask, asks)) tell(go());
  };
  return {
    question,
    /** `opens`: their own page, to change what they have. The group stays open otherwise. */
    separate: (studentId: StudentId, opens: boolean) => {
      leave();
      separated(cellOf(studentId));
      if (opens) open(studentId);
    },
    back: (studentId: StudentId) => {
      leave();
      const cell = cellOf(studentId);
      back(backQuestion(cell), () => rejoined(cell)).catch(reportError);
    },
    apartOnRow: (studentId: StudentId, rowId: RowId) => {
      leave();
      tell(rowSeparated(cellOf(studentId), rowId));
    },
    backOnRow: (studentId: StudentId, rowId: RowId) => {
      leave();
      const cell = cellOf(studentId);
      back(rowBackQuestion(cell, rowId, title), () => rowRejoined(cell, rowId)).catch(reportError);
    },
  };
}
