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

const drafts: Record<string, Draft> = {};
/** A bulletin half written when Edit was pressed on another. */
const aside: Record<string, Draft> = {};

export function draftEmpty(d: Draft) {
  return !d.editId && !d.body.trim() && !d.linkUrl.trim() && !d.files.length;
}

export function draftOf(cid: string): Draft {
  if (!drafts[cid]) {
    const kept: Partial<Draft> | null = _safeParseLS('gb-bulletins-draft-' + cid, null);
    drafts[cid] = { ...newDraft(), ...kept, open: !!kept };
  }
  return drafts[cid];
}

/** Keeps the box as it is now. An edit is not kept: the bulletin it changes is already posted. */
export function keepDraft(cid: string) {
  const d = draftOf(cid);
  if (d.editId) return;
  if (!d.body.trim() && !d.linkUrl.trim()) return localStorage.removeItem('gb-bulletins-draft-' + cid);
  const words = Object.fromEntries(Object.keys(EMPTY).map(k => [k, d[k as keyof typeof EMPTY]]));
  _safeLSSet('gb-bulletins-draft-' + cid, JSON.stringify(words));
}

/** The box emptied for an edit; what was half written comes back when the edit ends. */
export function draftForEdit(cid: string) {
  const was = draftOf(cid);
  if (!was.editId && !draftEmpty(was)) aside[cid] = was;
  return (drafts[cid] = newDraft());
}

/** Posted, saved or cancelled: the bulletin set aside for the edit, or an empty box. */
export function endDraft(cid: string) {
  const back = aside[cid];
  if (back) back.focus = 'words';
  delete aside[cid];
  drafts[cid] = back || newDraft();
  keepDraft(cid);
}
