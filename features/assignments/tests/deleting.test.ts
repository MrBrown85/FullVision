import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId, toModuleId } from '../../../data-api/ids.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { addModule, moveWorkTo } from '../../../data-api/workOrder.ts';
import { askDelete, askDeleteModule } from '../model/deleting.ts';
import { askedOf, bringIn } from '../model/bringIn.ts';
import { madePieceOfWork, openMade } from './made.ts';

const beside = toClassId('beside');
let classId: ClassId;
beforeAll(async () => {
  classId = await openMade({ assessments: [madePieceOfWork('b1', 'Map')], categories: [] });
  await lookInClass(beside);
});

it('asks before work goes, in today’s words, and names the class whose copy stays (N23 N24)', async () => {
  expect(askDelete(classId, toAssessmentId('points'))).toMatchObject({
    title: 'Delete “Quiz”?',
    message:
      'It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days.',
  });
  await bringIn(classId, { ...askedOf(beside), ticked: [toAssessmentId('b1')] }, plans => Promise.resolve(plans));
  expect(askDelete(beside, toAssessmentId('b1'))?.message).toMatch(/ It is also in Made 8; that copy stays\.$/);
  expect(askDelete(classId, toAssessmentId('gone'))).toBeNull();
});

it('asks before a module goes, with how much work moves out of it (F12 F18)', () => {
  const id = addModule(classId) ?? toModuleId('none');
  expect(askDeleteModule(classId, id).message).toBe('Delete this module?');
  moveWorkTo(classId, [toAssessmentId('lab'), toAssessmentId('talk')], id);
  expect(askDeleteModule(classId, id).message).toBe(
    '2 assessment(s) use this module. They will move to Ungrouped Assignments. Delete anyway?',
  );
});
