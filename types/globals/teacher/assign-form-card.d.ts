// What teacher/assign-form-card.js sets for other files to use: the Student Work card's rows.
declare var AssignFormCard: {
  listHtml(w: any, o: { due: string; collab: string; markup: boolean; cid?: string }): string;
  press(field: string, value: string, w: any): boolean;
  closeDate(w: any, v: string, due: string): boolean;
  holdSave(w: any): boolean;
  kinds(w: any): { photos: boolean; files: boolean; writing: boolean; recording: boolean; link: boolean };
  icon(name: string): string;
  START_MINUTES: number;
};
