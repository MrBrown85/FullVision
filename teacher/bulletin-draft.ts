/* bulletin-draft.ts: what is in each class's Bulletins box. A bulletin not posted yet is kept on this device until it
   is posted or cancelled, so a reload or a closed tab brings its words, link, kind and dates back; not its files.
   Sign-out removes it with every other gb- key. */
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';

export type DraftFile = { key: string; kind: string; title: string; pageCount: number; pages: PsPage[] };

const EMPTY = {
  kind: 'announcement',
  body: '',
  linkOn: false,
  linkUrl: '',
  linkTitle: '',
  until: '',
  assessmentId: '',
  reactions: false,
};
const newDraft = () => ({
  ...EMPTY,
  open: false,
  editId: '',
  files: [] as DraftFile[],
  removed: [] as string[], // a sent bulletin's files taken off in Edit, until Save
  note: '',
  busy: false,
  focus: '',
  nextFile: 1,
});
export type Draft = ReturnType<typeof newDraft>;

const KEY = 'gb-bulletins-draft-';
const drafts: Record<string, Draft> = {};
/** What this tab last read or kept. Another tab's words are never removed. */
const mine: Record<string, string | null> = {};
/** A bulletin half written when Edit was pressed on another. */
const aside: Record<string, Draft> = {};

export function draftEmpty(d: Draft) {
  return !d.editId && !d.body.trim() && !d.linkUrl.trim() && !d.files.length;
}

export function draftOf(cid: string): Draft {
  if (!drafts[cid]) {
    mine[cid] = localStorage.getItem(KEY + cid);
    const kept: Partial<Draft> | null = _safeParseLS(KEY + cid, null);
    drafts[cid] = { ...newDraft(), ...kept, open: !!kept };
  }
  return drafts[cid];
}

/** Is one kept on the device, by this tab or another? */
export const draftKept = (cid: string) => !!localStorage.getItem(KEY + cid);

/** Keeps the box as it is now, when the teacher changed it. An edit is not kept: its bulletin is already posted. */
export function keepDraft(cid: string) {
  const d = draftOf(cid);
  if (d.editId) return;
  if (!d.body.trim() && !d.linkUrl.trim()) {
    if (localStorage.getItem(KEY + cid) === mine[cid]) localStorage.removeItem(KEY + cid);
    return;
  }
  const words = Object.fromEntries(Object.keys(EMPTY).map(k => [k, d[k as keyof typeof EMPTY]]));
  mine[cid] = JSON.stringify(words);
  _safeLSSet(KEY + cid, mine[cid]);
}

/** The box emptied for an edit; what was half written comes back when the edit ends. */
export function draftForEdit(cid: string) {
  const was = draftOf(cid);
  if (!was.editId && !draftEmpty(was)) aside[cid] = was;
  return (drafts[cid] = newDraft());
}

/** Posted, saved or cancelled: the bulletin set aside for the edit, or an empty box. */
export function endDraft(cid: string) {
  const wasEdit = drafts[cid]?.editId;
  const back = aside[cid];
  if (back) back.focus = 'words';
  delete aside[cid];
  drafts[cid] = back || newDraft();
  if (!wasEdit) keepDraft(cid);
}
