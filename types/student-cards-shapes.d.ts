// Shapes for teacher/student-cards.js, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** One student's card as the card list gives it (listStudentCards), or as _putMade builds it after a press. It never holds the code. */
interface StudentCardRow {
  id: string;
  enrollment_id: string;
  created_at?: string;
  printed_at: string | null;
  last_opened_at: string | null;
  locked_at: string | null;
  wrong_tries: number;
  wrong_tries_7d: number;
  works_until: string | null;
  needs_new: boolean;
  seq?: number;
}

/** One student's answer from makeStudentCards (or 'unanswered', this file's word for a request that got none). */
interface StudentCardMade {
  enrollment_id: string;
  result: string;
  card_id?: string;
  code?: string;
  password?: string;
  seq?: number;
  works_until?: string | null;
}

/** One card to print: what cardItems builds from a made card. */
interface StudentCardItem {
  id: string;
  name: string;
  sortName: string;
  code: string;
  url: string;
  password: string;
  seq: number | null;
}

/** One student a press is asked to make a card for, and the card it replaces. */
interface StudentCardAsk {
  enrollment_id: string;
  replaces: string | null;
}

/** What became of each student whose card a press named (the `replaced` note in the file's header). */
interface StudentCardsReplaced {
  cards: Record<string, { id: string; seq: number | null }>;
  after: number;
  single: string | null;
  count: number;
  failed: boolean;
}

/** One class's state in the Student Cards list (the `_state` entry for a class id). */
interface StudentCardsState {
  cards: StudentCardRow[] | null;
  at: number;
  loading: Promise<void> | null;
  looking: boolean;
  making: Promise<number> | null;
  failed: boolean;
  msg: string;
  waiting: number | null;
  replaced: StudentCardsReplaced | null;
  reads: number;
  landed: number;
  pressed: number;
  again: boolean;
  filter: string;
  picking: boolean;
}

/** The question a Yes/Cancel dialog asks (newCardQuestion and its kin). */
interface StudentCardsQuestion {
  title: string;
  message: string;
  ok: string;
}

/** What the Cards Work Until menu offers: the course's last day, and the reporting period's when that is another day. */
interface StudentCardsUntilDays {
  course: string;
  term: string;
}

/** getCardsWorkUntil's answer. */
interface StudentCardsUntil {
  chosen: string | null;
  date: string;
  known: boolean;
  reporting: boolean;
}
