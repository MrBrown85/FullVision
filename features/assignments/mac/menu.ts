// What a line of a card's menu does, for the Mac, and the card's own buttons.
import { hideChecklists } from '../../../data-api/checklists.ts';
import { duplicateWork } from '../../../data-api/classCopies.ts';
import { assignDrafts, unassign } from '../../../data-api/drafts.ts';
import { hidesChecklists, readLevelWords, setLevelWords } from '../../../data-api/grading.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { toModuleId } from '../../../data-api/ids.ts';
import { deleteModule, moveWorkBeside, moveWorkTo } from '../../../data-api/workOrder.ts';
import { askDelete, askDeleteModule, workDeleted } from '../model/deleting.ts';
import { UNGROUPED } from '../model/asked.ts';
import { askEveryone, everyoneSet } from '../model/fill.ts';
import { besideOf } from '../model/menu.ts';
import { askTakeBack, cardReturned, readCardReturn, takenBack } from '../model/returning.ts';
import type { WorkAnswer } from './answer.ts';
import { askedFirst, opens, said } from './answer.ts';

function moved(classId: ClassId, id: AssessmentId, by: -1 | 1): WorkAnswer {
  const beside = besideOf(classId, id, by);
  if (beside) moveWorkBeside(classId, id, beside, by > 0);
  return said(null);
}

/** Lines the page does itself (Edit, Print, Class Results, the ways to grade) come to nothing here. */
const DOES: Readonly<Record<string, (classId: ClassId, id: AssessmentId, at: string, isSure: boolean) => WorkAnswer>> =
  {
    assign: (classId, id) => {
      assignDrafts(classId, [id]);
      return said(null);
    },
    unassign: (classId, id) => {
      unassign(classId, id);
      return said(null);
    },
    checklists: () => {
      hideChecklists(!hidesChecklists());
      return said(null);
    },
    levelWords: () => {
      setLevelWords(readLevelWords() === 'show' ? 'hide' : 'show');
      return said(null);
    },
    everyone: (classId, id, at, isSure) =>
      askedFirst(askEveryone(classId, id, Number(at)), isSure, () => said(everyoneSet(classId, id, Number(at)))),
    duplicate: (classId, id) => opens(duplicateWork(classId, id)),
    moveUp: (classId, id) => moved(classId, id, -1),
    moveDown: (classId, id) => moved(classId, id, 1),
    module: (classId, id, at) => {
      moveWorkTo(classId, [id], at === UNGROUPED ? null : toModuleId(at));
      return said(null);
    },
    takeBack: (classId, id, _, isSure) =>
      askedFirst(askTakeBack(classId, id), isSure, () => {
        takenBack(classId, id);
        return said(null);
      }),
    return: (classId, id, _, isSure) =>
      askedFirst(readCardReturn(classId, id)?.question ?? null, isSure, () => {
        cardReturned(classId, id);
        return said(null);
      }),
    delete: (classId, id, _, isSure) =>
      askedFirst(askDelete(classId, id), isSure, () => said(workDeleted(classId, id))),
  };

/** `line` is its id: "assign", "everyone:4", "module:<id>", or "return" for the card's Return 3 Graded. */
export function cardMenuChose(classId: ClassId, id: AssessmentId, line: string, isSure: boolean): WorkAnswer {
  const at = line.indexOf(':');
  const [does, what] = at < 0 ? [line, ''] : [line.slice(0, at), line.slice(at + 1)];
  return DOES[does]?.(classId, id, what, isSure) ?? said(null);
}

/** Its work stays, in no module. */
export const moduleDeleteChosen = (classId: ClassId, id: ModuleId, isSure: boolean): WorkAnswer =>
  askedFirst(askDeleteModule(classId, id), isSure, () => {
    deleteModule(classId, id);
    return said(null);
  });
