// shared/data-work-kinds.js: the five kinds of work a piece takes (Photos, Files, Text Editor, Recording, Link), read
// from its Student Work answers as the server's public._work_takes reads its row.
type WorkKindsAnswer = { photos: boolean; files: boolean; writing: boolean; recording: boolean; link: boolean };
declare var WorkKinds: {
  /** The five names, in the card's order. */
  KINDS: string[];
  /** The kinds a piece takes, from its answers ({ students_send, takes_photos, takes_writing, takes_recording, takes_link }). */
  of(w: Record<string, any> | null | undefined): WorkKindsAnswer;
  /** Whether one of the five is on. */
  anyOn(kinds: Record<string, any> | null | undefined): boolean;
  /**
   * Whether a save for this class may name the kinds: Demo Mode always; signed in, once the server has shown it keeps
   * them (its list of the class's work says work_kinds, or a row carries takes_photos). False until that list is read.
   */
  known(cid: string): boolean;
};
