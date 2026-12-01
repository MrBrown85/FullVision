// What teacher/student-comps.js sets for other files to use, as the type check sees it.
interface Window {
  // Your Competencies on the student Overview, and the ranking the Competencies tab shares (teacher/student-comps.js).
  StudentComps: { html(m: unknown): string; rank(items: unknown[]): { hi: any[]; lo: any[] } };
}
