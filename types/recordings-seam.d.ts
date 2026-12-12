// Globals for the recordings-seam slice (docs/plans/audio-submissions-plan.md). Declared here, read through types/globals.d.ts.

type RecPart = {
  id: string;
  name: string;
  by: string;
  speakers: string[];
  ms: number;
  keep: number[][];
  peaks: number[];
  mime: string;
  at: string;
  state: 'ready' | 'uploading';
  isNew?: boolean;
  /** Demo Mode only: which sample file (1 or 2) plays this part. */
  sample?: number;
  /** Demo Mode only: an address that plays this part. */
  url?: string;
};
type RecMember = { id: string; name: string; initials: string };
type RecTranscript = { by: 'students' | 'teacher'; lang: string; lines: { at: number; part: string; text: string }[] };
/** mark: a level the teacher clicked at that moment (its id starts mk-, its text may be empty); rec-feedback says so. */
type RecComment = { id: string; at: number; crit: string | null; text: string; mark?: boolean };
type Recording = {
  assessmentId: string;
  parts: RecPart[];
  members: RecMember[];
  me: string;
  status: 'none' | 'draft' | 'sent' | 'returned' | 'revise';
  sentAt: string | null;
  sentBy: string | null;
  link: { url: string; at: string } | null;
  transcript: RecTranscript | null;
  targetMs: number | null;
  targetPer: 'all' | 'each';
  canUnsend: boolean;
  lastDevice: 'phone' | 'computer' | null;
  /** Added by the seam: the piece's name, and how its dates stand. */
  title?: string;
  window?: 'open' | 'late' | 'closed';
  /** The piece's last day, when it is closed. */
  closesOn?: string | null;
  /** Returned for revision and not yet sent again: send it by, what to fix, and when it came back. */
  revise?: { sendBy: string; fix: string; returnedAt: string | null } | null;
  /** The teacher's copy only: which sending this is, and the first sending to compare (null for a first one). */
  version?: number;
  first?: { sentAt: string | null; parts: RecPart[] } | null;
};
type RecSettings = {
  takesRecording: boolean;
  minutes: number | null;
  per: 'all' | 'each';
  takesLink: boolean;
  selfGroups: 'no' | 'yes' | 'ok';
  groupMax: number | null;
};

declare var RecordingData: {
  of(cid: string, aid: string, sid: string): Recording | null;
  refresh(cid: string): Promise<void>;
  openPart(cid: string, part: RecPart): Promise<{ url: string; release: () => void }>;
  comments(cid: string, aid: string, sid: string): RecComment[];
  saveComments(cid: string, aid: string, sid: string, list: RecComment[]): Promise<void>;
  transcript(cid: string, aid: string, sid: string): RecTranscript | null;
  saveTranscript(cid: string, aid: string, sid: string, t: Partial<RecTranscript>): Promise<void>;
  minutes(cid: string, aid: string): number;
  settings(cid: string, aid: string): RecSettings;
  sync(cid: string, opts?: { force?: boolean }): Promise<void>;
  saveSettings(cid: string, aid: string, patch: Record<string, unknown>): Promise<void>;
  settingsOut(
    cid: string,
    aid: string,
    keys: Record<string, unknown>,
    now: Record<string, unknown>,
  ): Record<string, unknown>;
  _seed(cid: string, items: unknown[]): void;
  _has(cid: string): boolean;
};

declare function seedDemoRecordings(cid: string): boolean;
