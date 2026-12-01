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
  notes(ctx: any): { kind: string; html: string }[];
}

declare var TeamTeacherModel: TeamTeacherModelApi;
declare var TeamDialog: {
  open(o: {
    id: string;
    width: number;
    labelledBy: string;
    html: string;
    onClose?: () => void;
    onEscape?: () => boolean;
  }): { el: HTMLElement; close: () => void };
  current(): HTMLElement | null;
};
declare var TeamAsking: { open(cid: string, aid: string): Promise<boolean> };
declare var TeamChangeDialog: {
  open(cid: string, aid: string, opts?: { focusTeam?: string; then?: (result: any) => void }): boolean;
};
declare var TeamChangeMove: {
  wire(
    dlg: { el: HTMLElement; close: () => void },
    S: any,
    draw: () => void,
    setResult: (r: any) => void,
    h: any,
  ): void;
  snap(el: Element): Record<string, { x: number; y: number }>;
  glide(el: Element, was: Record<string, { x: number; y: number }>): void;
  closeMenu(): boolean;
};
declare var TeamHooks: {
  menuItem(
    cid: string,
    a: any,
    itemFn: (attrs: string, icon: string | null, label: string, cls?: string) => string,
  ): string;
  cardButton(cid: string, a: any): string;
  inboxCards(cid: string): string;
  changed(cid: string, result?: any): void;
};
declare var TeamPhone: {
  pill(cid: string, a: any): string;
  open(cid: string, aid: string): Promise<boolean>;
  changed(cid: string): void;
  redraw(cid: string, aid: string, markId?: string): Promise<unknown>;
};
declare var TeamPhoneChange: { open(cid: string, aid: string, teamId: string): void };
declare var TeamRequests: TeamRequestsApi;
