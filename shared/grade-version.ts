// The version of the grade data. The old data layer raises it with every change to what a grade is worked out from
// (shared/data-local-copies.ts and the files beside it), and shared/calc.ts, where it is loaded, then forgets the grades
// that can have moved. It is apart from calc.ts so that what waited on a device can be sent with no grade math in the page.

export let gradeVersion = 0;
/** The latest version that can have moved any grade. */
export let anyGradeAt = 0;
/** Each student with the version of their latest change since then. */
export const studentAt = new Map<string, number>();
// IE turns to F the day a course ends, in the class's time zone, and every zone's day starts on a quarter hour: the
// first save in a new one forgets every grade.
let quarterHour = 0;

/** Say the grade data changed. A change that says no more can have moved any grade. `onlyStudent`: nothing did but that
 * student's own marks, and no grade reads another student's. */
export function bumpGradeData(onlyStudent?: string) {
  gradeVersion++;
  const now = Math.floor(Date.now() / 900000);
  if (onlyStudent && now === quarterHour) return void studentAt.set(onlyStudent, gradeVersion);
  quarterHour = now;
  anyGradeAt = gradeVersion;
  studentAt.clear();
}

// The bridge: tests ask for it by name.
Object.assign(window, { bumpGradeData });
