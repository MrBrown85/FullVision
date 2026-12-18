// Globals for the teacher's group screens (docs/plans/audio-submissions-plan.md, G3). Read through types/globals.d.ts.

interface TeamTeacherModelApi {
  askedText(iso: string, withDay: boolean): string;
  addedText(added: { photos: number; writing: boolean; parts: number }, count: number, phone: boolean): string;
  noteOf(ask: TeamAsk, phone: boolean): string;
  listNames(names: string[]): string;
  shortNames(members: { name: string }[]): string;
  faceClass(i: number): string;
  isQuiz(cid: string, aid: string): boolean;
  sentOf(cid: string, aid: string, sid: string): { graded: boolean; started: boolean; parts: number; label: string };
  move(cols: string[][], sid: string, to: number | 'new' | 'none'): string[][];
  regroup(cols: string[][], locked: Record<string, boolean>, mode: 'individual' | 'pair'): string[][];
  notes(ctx: {
    before: string[][];
    draft: string[][];
    locked: Record<string, boolean>;
    esc: (s: string) => string;
    started: (sid: string) => boolean;
    parts: (sid: string) => number;
    first: (sid: string) => string;
    pronoun: (sid: string) => string;
  }): { kind: string; html: string }[];
}
