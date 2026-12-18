// Globals for the student's Work Together screens (docs/plans/audio-submissions-plan.md, slice G2). Read through types/globals.d.ts.

interface TeamRow {
  id: string;
  name: string;
  badge: string;
  when: string;
  canRemove: boolean;
}
interface Window {
  /** s/team.ts: the hooks s/send.ts and s/app.ts call. */
  TeamSend: { blockHtml(send: StudentSendJob, p: SvPiece): string; demoHash(hash: string): string };
}
