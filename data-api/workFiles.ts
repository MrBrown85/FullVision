// What a student handed in besides pages and writing: a file read in its own app, the Word file a writing came from, and
// links the teacher added. A file is only ever saved to the device, never shown.
import { fieldsOf, listOf, textOf } from './check.ts';
import type { Fields } from './check.ts';
import type { ClassId, HandInId } from './ids.ts';
import { toHandInId } from './ids.ts';
import './layer.ts';
import { studentWorkOriginal } from '../shared/data-teacher-writing.ts';
import { KeptFile } from '../shared/kept-file.ts';
import { WritingWork } from '../shared/writing-work.ts';
import type { Cell } from './marks.ts';

/** A Pages, Keynote, Numbers, Excel, PowerPoint or old Word file. */
export interface KeptWorkFile {
  readonly id: HandInId;
  /** "Pages File". */
  readonly what: string;
  /** The app it is read in: "Pages". */
  readonly app: string;
  /** "Download the Pages File". */
  readonly button: string;
}

const kindOf = (one: Fields) => {
  const id = textOf(fieldsOf(one['kept'])['kind']);
  return Object.entries(KeptFile.KINDS).find(([kind]) => kind === id) ?? null;
};

export const keptIn = (parts: readonly Fields[]): readonly KeptWorkFile[] =>
  parts.flatMap(one => {
    const [, says] = kindOf(one) ?? [];
    return says ? [{ id: toHandInId(one['id']), ...says }] : [];
  });

export interface WorkLink {
  readonly name: string;
  readonly address: string;
  /** "docs.google.com". */
  readonly site: string;
}

/** Web addresses only. */
export const linksIn = (parts: readonly Fields[]): readonly WorkLink[] =>
  parts
    .flatMap(one => listOf(one['links']).map(fieldsOf))
    .filter(({ url }) => /^https?:\/\//i.test(textOf(url)))
    .map(({ title, url, host }) => ({ name: textOf(title) || textOf(url), address: textOf(url), site: textOf(host) }));

/** Whether the Word file a writing came from is kept. The writing is read first. */
export async function hasWordFile({ classId }: Cell, id: HandInId): Promise<boolean> {
  const opened = await WritingWork.load(classId, { id });
  return studentWorkOriginal({ id }, opened && { original: Number(opened.original) || 0 }) !== null;
}

/** Where a file can be saved from, for a minute, and what to call it. */
export interface FileToSave {
  readonly address: string;
  readonly name: string;
  /** It is held in this page: let it go once it is saved. */
  readonly isHere: boolean;
}

/** The file as it was handed in. Null when it can't be had. */
export async function openFile(classId: ClassId, id: HandInId): Promise<FileToSave | null> {
  const found = fieldsOf(await Promise.resolve(KeptFile.link(classId, id, 'doc')).catch(() => null));
  const address = textOf(found['url']);
  return address ? { address, name: textOf(found['name']), isHere: Boolean(found['local']) } : null;
}
