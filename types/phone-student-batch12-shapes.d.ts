// Shapes for batch 12 of the strict-types work: the phone's student profile
// (teacher-mobile/student-detail.js, grade-photos.js), the student page's feedback and data
// files (s/feedback.js, s/student-data.js), the photo queue and Restore Class from Backup.
// They list the fields those files read. The shared client shapes (FvStudent, FvAssessment,
// FvObservation, FvScoreEntry) are in data-shapes.d.ts. A field a file reads in two spellings
// is declared in both, optional, as the code reads it. No running code reads this file.

/** A question of a questionnaire, as the phone's profile reads it. */
interface SdQuestion {
  id: string;
  kind: string;
  prompt?: string;
  core_ids?: string[];
  teacher_only?: boolean;
}

/** A student's answer: words, a number, or JSON (a list, or a scale's levels and reasons). */
interface SdAnswer {
  text?: unknown;
  num?: unknown;
  json?: any;
}

/** One question with the answer to it (null when skipped). */
interface SdItem {
  q: SdQuestion;
  v: SdAnswer | null;
}

/** One submission (StudentVoice.entries). */
interface SdEntry {
  qid: string;
  kind?: string;
  title?: string;
  at?: string;
  items: SdItem[];
}

/** About Me, placed by name; `rest` holds the answers nothing places. */
interface SdAbout {
  at?: string;
  say?: SdItem;
  languages?: SdItem;
  learns?: SdItem;
  goodAt?: SdItem;
  hard?: SdItem;
  goal?: SdItem;
  outside?: SdItem;
  note?: SdItem;
  rest?: SdItem[];
}

/** The newest Goal Check-In. */
interface SdCheckin {
  at?: string;
  status: SdItem | null;
  next: SdItem | null;
  core: SdItem | null;
  coreGoal: SdItem | null;
}

/** What StudentVoice.profile gives. */
interface SdVoice {
  about: SdAbout | null;
  checkin: SdCheckin | null;
  reflections: SdEntry[];
}

/** What the profile page is drawn from (renderDetail passes it to _profileHtml). */
interface SdProfileIn {
  st: FvStudent;
  cid: string;
  badges: string;
  voice: SdVoice | null;
  list: SdEntry[];
  obs: FvObservation[];
  allObs: FvObservation[];
  obsHtml: (ob: FvObservation) => string;
  assessHtml: string;
  compsHtml: string;
}

/** A term's dates, as the profile filters observations by them. */
interface SdTerm {
  startsOn?: string;
  endsOn?: string;
}

/** A questionnaire, as the profile lists the ones a student has not answered. */
interface SdQnr {
  id: string;
  title?: string;
}

/** A folder of competencies with its sections (getGroupedSections). */
interface SdGroupInfo {
  group: { id: string; label?: string; name?: string };
  sections: FvSection[];
}

/** The work shown for a student on a piece: their own send, or (on a One per Group piece) the group's, as one answer. */
interface PhoneWorkAnswer extends FvWorkSubmission {
  group?: boolean;
  sender?: string;
}
