// What teacher/assign-form-groups.js sets for other files to use: the Students row's group switches.
declare var AssignFormGroups: {
  html(w: any): string;
  refresh(w: any, focusSel?: string): void;
  press(field: string, value: string, w: any): boolean;
  forSave(w: any): void;
  offered(w: any): boolean;
};
