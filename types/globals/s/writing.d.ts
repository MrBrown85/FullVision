// What s/writing.ts sets for other files to use through its bridge, as the type check sees it (docs/plans/
// es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var Writing: {
  open(send: StudentSendJob, p: SvPiece): void;
  lastWords(): unknown;
  signedInAgain(): void;
  repaintSend(send: StudentSendJob): void;
  on(): boolean;
  draftOf(
    send: Pick<import('../../../s/writing-drafts.ts').DraftKey, 'id' | 'student'>,
  ): import('../../../s/writing-drafts.ts').DraftHeld | null;
  sent(send: StudentSendJob): void;
  prefetch(
    send: import('../../../s/writing-drafts.ts').DraftKey,
  ): Promise<import('../../../s/writing-drafts.ts').DraftHeld | null>;
};
