// What scripts/build-student-math.mjs packs for the student-submit edge function, in the order the student page
// runs it. window.mjs is first: the others need it as they load.
import './window.mjs';
import '../../s/student-data.ts';
import '../../shared/constants.ts';
import '../../shared/rubric-scale.ts';
import '../../shared/student-view.ts';
import '../../shared/student-grades.ts';

export const StudentData = globalThis.StudentData;
export const StudentView = globalThis.StudentView;
