// Globals for the student's Work Together screens (docs/plans/audio-submissions-plan.md, slice G2). Read through types/globals.d.ts.

interface TeamRow {
  id: string;
  name: string;
  badge: string;
  when: string;
  canRemove: boolean;
}
interface Window {
  /** s/team-model.js: the pure parts (code boxes, messages, rows). */
  TeamModel: any;
  /** s/team-view.js: the HTML. */
  TeamView: any;
  /** s/team.js: the hooks s/send.js and s/app.js call. */
  TeamSend: { blockHtml(send: any, p: any): string; demoHash(hash: string): string };
}
