// What teacher/print-box.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.

/** One value in a Print Box menu. */
interface PbMenuItem {
  value: string;
  label: string;
  help?: string;
}

/** What a dialog hands PrintBox.bind (teacher/print-box-bind.ts lists each in the comment above bind). */
interface PbHandlers {
  menu(key: string): { items: PbMenuItem[]; value: string };
  pick(key: string, value: string): void;
  seg(key: string, value: string): void;
  toggle(key: string, checked: boolean, el: HTMLInputElement): void;
  change?(e: Event): void;
  page?(dir: number): void;
  click?(e: MouseEvent): boolean | void;
  cancel(): void;
  print(): void;
}

/** What teacher/print-box-bind.ts adds to PrintBox. */
interface PrintBoxBind {
  closeMenu(refocus: boolean): boolean;
  bind(overlay: HTMLElement, h: PbHandlers): () => void;
}

declare var PrintBox: typeof import('../../../teacher/print-box.ts').PrintBox & PrintBoxBind;
