// Shapes for teacher/assign-blank-rubric.js (the Blank Rubric editor in the Assignments form). Types only.

type RubricEditorBlank = import('./L1-12.js').RubricEditorBlank;

/** The competency picker open on the Blank Rubric card: `i` is the criterion it adds to (-1 for a new criterion, -2 for the whole rubric). */
export interface BlankPicker {
  i: number;
  query: string;
}

/** The Blank Rubric card's state with the menus it opens: a criterion's ··· menu, a level's ▾ menu and the competency picker. */
export interface BlankCard extends RubricEditorBlank {
  menu?: number | null;
  colMenu?: number | null;
  picker?: BlankPicker | null;
  focusName?: boolean;
}

/** The Assignments page's state as assign-blank-rubric.js reads it: the blank card is typed. It is null until the card first opens; the code that draws it runs only while it is set, so it is typed as set (the one place that clears it is listed in the batch report). */
export type BlankPageState = Omit<AssignPageState, '_blank'> & { _blank: BlankCard | null };

/** An element of the card with its data-* values as strings (a button or a pick the handlers read `dataset` from). */
export type BlankActEl = HTMLElement & { dataset: Record<string, string> };

/** A key event from inside the card. */
export type BlankKeyEvent = KeyboardEvent & { target: BlankActEl };

/** A click or other event from anywhere on the page: the target is an element. */
export type BlankPointEvent = Event & { target: BlankActEl };

/** A typing or change event on one of the card's fields (an input, textarea or select). */
export type BlankFieldEvent = Event & { target: FvActionEl };

/** One row of the grid as the sizing passes see it: its text boxes (the criterion's name first when `name`), then their heights read in the second pass. */
export interface BlankSizeRow {
  boxes: HTMLElement[];
  name: boolean;
  heights: number[];
}
