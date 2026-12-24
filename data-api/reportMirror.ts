// The engine's side of Print Reports on the Mac: its pages run in a web view on a copy of the class
// (scripts/teacher-pack/report-canvas.mjs). What they save is saved here, and what the copy hasn't got is read here.
import { fieldsOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { saveCommentChange } from './commentSaved.ts';
import { keepOnDevice } from './devicePrefs.ts';
import type { Saved } from './passOn.ts';
import { keepPrinting } from './printGrades.ts';
import { saveClassSetup } from './reportSetup.ts';

/** Each as the pages called it: data-api/passOn.ts. */
const SAVES: Readonly<Record<Saved, (...asked: never[]) => unknown>> = {
  saveClassSetup,
  saveCommentChange,
  keepPrinting,
  keepOnDevice,
};

const isSaved = (name: string): name is Saved => Object.hasOwn(SAVES, name);

/** Saves what the pages did. `asked`: what they called it with, as text. */
export function savedOnPages(name: string, asked: string): void {
  if (!isSaved(name)) return;
  const list: unknown = JSON.parse(asked);
  if (Array.isArray(list)) Reflect.apply(SAVES[name], undefined, list);
}

/** The class's answers and totals, which its reports print and it opens without. Only these may be asked for. */
const READS = [
  'listCourseTermAttendance',
  'listCourseResponses',
  'listCourseQuestionnaires',
  'listQuestionnaireTemplates',
];

/** A read of the server's for the pages, as text. */
export async function readForPages(classId: ClassId, name: string, asked: string): Promise<string> {
  const read: unknown = READS.includes(name) ? fieldsOf(Reflect.get(window, 'v2'))[name] : null;
  const list: unknown = JSON.parse(asked);
  if (typeof read !== 'function' || !Array.isArray(list)) return 'null';
  if (list.length && textOf(list[0]) !== classId) return 'null';
  const answer: unknown = await Reflect.apply(read, undefined, list);
  return JSON.stringify(answer ?? null);
}
