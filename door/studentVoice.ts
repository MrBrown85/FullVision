// What a student said of themselves in the class's questionnaires: About Me, the Goal Check-In and their reflections.
import type { Voice } from '../data-api/studentVoice.ts';
import { voiceIn } from '../data-api/studentVoice.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { entriesOf } from './voiceEntries.ts';

export { coreNameOf } from '../data-api/studentVoice.ts';
export type * from '../data-api/studentVoice.ts';

export const readVoice = kept((classId: ClassId, studentId: StudentId): Voice => {
  const isAboutOn = layer()
    .forms.list(classId)
    .some(({ kind, isOn }) => kind === 'about_me' && isOn);
  return voiceIn(entriesOf(classId, studentId), isAboutOn);
});
