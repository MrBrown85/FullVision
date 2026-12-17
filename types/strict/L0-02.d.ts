// Shapes shared by the data-*.js files of strict batch L0-02. Types only.

/** The name fields of a student, as the name helpers (shared/data-utilities.ts) read them. */
export interface L002NamedStudent {
  preferred?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  [key: string]: unknown; // any student record fits, so a record without these names is not refused
}
