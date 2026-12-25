// For the Class: the lines the teacher writes once, and where each goes. A comment only ever promises help the teacher has
// ticked. An approved comment keeps its line, and says that the class's has changed.
import type { LineKind } from '../../../data-api/classLines.ts';
import { addLine, pickLine, saveClosing, saveLateLine, tickLine } from '../../../data-api/classLines.ts';
import type { ClassLine, Context } from '../../../data-api/commentEngine.ts';
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import { readClassComments } from '../../../data-api/commentFacts.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { readSavedComment, saveCommentChange } from '../../../data-api/commentSaved.ts';
import type { Desk } from './desk.ts';
import { commit, readDesk } from './desk.ts';
import { draftedAgain } from './generate.ts';
import { habitNames, ratingOf } from './habits.ts';
import { boxOf, insertAt, placeFor } from './parts.ts';
import { classLineText } from './recover.ts';
import type { Row } from './rows.ts';
import { classRow, stepAt } from './rows.ts';

/** The step each line fills. */
export const LINE_STEPS = {
  support: 'support',
  language: 'languageGoals',
  late: 'lateWork',
  closing: 'closer',
} as const;
export type ClassLineKind = 'support' | 'language' | 'closing' | 'late';

/** The line this student's comment would have. '' for none. */
export const lineFor = ({ context }: Desk, kind: ClassLineKind): string => classLineText(context, LINE_STEPS[kind]);

export interface LineChoice {
  readonly id: string;
  /** As this student's comment would say it. */
  readonly text: string;
  readonly isOn: boolean;
  /** This student's comment uses it. */
  readonly isUsed: boolean;
  /** What it fits: "Significance". '' when it says nothing of that. */
  readonly fits: string;
}

export interface LineMenu {
  readonly choices: readonly LineChoice[];
  /** The teacher left it out for this student. */
  readonly isLeftOut: boolean;
}

const ratingsIn = (desk: Desk): Record<string, number> =>
  Object.fromEntries(
    habitNames()
      .map(({ key }) => [key, ratingOf(desk, key)] as const)
      .filter(([, rating]) => rating),
  );

function fitOf(line: ClassLine, desk: Desk): string {
  const { facts } = desk;
  const own = commentBank().supportFit(line, facts, ratingsIn(desk));
  const names = (own ? [own] : (line.fits ?? [])).map(key => commentBank().fitName(key, facts));
  return names.find(Boolean) ?? '';
}

export function supportMenu(desk: Desk): LineMenu {
  const { facts, place } = desk;
  const isLeftOut = facts.classLines.pick === 'none';
  const used = isLeftOut ? null : commentBank().supportChoice(facts, ratingsIn(desk));
  const lines: ClassLine[] = commentBank().supportChecklist(place.classId, facts.family);
  return {
    isLeftOut,
    choices: lines.map(line => {
      const isUsed = used?.line.id === line.id;
      const isFit = Boolean(commentBank().supportFit(line, facts, ratingsIn(desk)));
      const { id, text, on } = line;
      return { id, text, isOn: on, isUsed, fits: isUsed && !isFit ? '' : fitOf(line, desk) };
    }),
  };
}

export function languageMenu(desk: Desk): LineMenu {
  const { facts, context, place } = desk;
  const used = commentBank().languageGoalChoice(facts)?.line.id;
  const said = (text: string) => engine().fillSentence({ id: '', group: '', text }, context);
  return {
    isLeftOut: !used,
    choices: commentBank()
      .languageGoalsChecklist(place.classId)
      .map(({ id, text, on }) => ({ id, text: said(text), isOn: on, isUsed: id === used, fits: '' })),
  };
}

const textOf = (text: string, was: string, now: string): string => {
  if (now) return text.replace(was, () => now);
  return text
    .replace(was, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
};

/** A support line picked for a comment with none goes in where its part falls: before the meeting in an IE comment. */
function withSupport(desk: Desk, line: string): readonly Row[] {
  const { rows, path } = desk;
  if (rows.some(({ step, text }) => step === 'support' || text === line)) return rows;
  const comesAfter = ({ step }: Row) =>
    path === 'ie' ? step === 'ieMeeting' || step === 'closer' : step !== null && stepAt(step) > stepAt('support');
  const at = rows.findIndex(comesAfter);
  return insertAt(rows, at < 0 ? rows.length : at, classRow('support', line));
}

/** The comment on screen once the class's lines have changed. `was`: the line as this comment had it. */
function followLine(place: CommentPlace, kind: ClassLineKind, was: string): void {
  const desk = readDesk(place);
  if (!desk || desk.isApproved || !desk.rows.length) return;
  const now = lineFor(desk, kind);
  if (now === was) return;
  if (was) {
    const step = LINE_STEPS[kind];
    const next = desk.rows.flatMap(row =>
      !row.isClassLine || row.step !== step ? row : now ? classRow(step, now) : [],
    );
    if (next.some((row, i) => row !== desk.rows[i]) || next.length !== desk.rows.length) commit(desk, next);
    return;
  }
  const next = kind === 'support' ? withSupport(desk, now) : draftedAgain(desk);
  if (next && next !== desk.rows) commit(desk, next);
}

/** The same line in every other comment of the report that isn't approved. */
function followInOthers({ classId, studentId, report }: CommentPlace, was: string, now: string): void {
  if (!was || was === now) return;
  for (const { sid } of readClassComments(classId, String(report))) {
    const place = { classId, studentId: sid, report };
    const { words, approvedAt } = readSavedComment(place);
    if (sid !== studentId && !approvedAt && words.includes(was))
      saveCommentChange(place, { words: textOf(words, was, now) });
  }
}

type Saving = (place: CommentPlace) => boolean;

function changeLine(desk: Desk, kind: ClassLineKind, save: Saving): void {
  const was = lineFor(desk, kind);
  if (save(desk.place)) followLine(desk.place, kind, was);
}

/** Uses a line for this student alone, or 'none' to leave the sentence out. */
export const pickForStudent = (desk: Desk, kind: LineKind, line: string): void =>
  changeLine(desk, kind, ({ classId, studentId, report }) => pickLine(classId, kind, studentId, report, line));

export const tickForClass = (desk: Desk, kind: LineKind, line: string, isOn: boolean): void =>
  changeLine(desk, kind, ({ classId }) => tickLine(classId, kind, line, isOn));

export function addForClass(desk: Desk, kind: LineKind, text: string): void {
  if (text.trim()) changeLine(desk, kind, ({ classId }) => addLine(classId, kind, text.trim()));
}

/** Puts a closing sentence or a late work line in place of the old one, in every comment of the report not yet approved.
    Empty, it comes out of them. */
export function saveForClass(desk: Desk, kind: 'closing' | 'late', text: string): void {
  const line = text.trim();
  const was = classLine(desk.context, kind);
  changeLine(desk, kind, ({ classId }) =>
    kind === 'closing' ? saveClosing(classId, line) : saveLateLine(classId, line),
  );
  followInOthers(desk.place, was, line);
}

/** The class's own line, whether or not this student's comment may have it. */
const classLine = ({ _f: facts }: Context, kind: 'closing' | 'late'): string => facts?.classLines[kind] ?? '';
export const lineOfClass = ({ context }: Desk, kind: 'closing' | 'late'): string => classLine(context, kind);

/** Say This on a line of the class's. */
export function sayLine(desk: Desk, kind: ClassLineKind): readonly Row[] {
  const line = lineFor(desk, kind);
  const { rows } = desk;
  const isThere = !line || rows.some(({ step }) => step === LINE_STEPS[kind]);
  return isThere ? rows : insertAt(rows, placeFor(rows, 'class'), classRow(LINE_STEPS[kind], line));
}

/** Use, in the Comment Bank, on the class's closing sentence. `gap`: how many sentences come before it, null for its usual
    place. */
export function putClosing(desk: Desk, text: string, gap: number | null): string {
  const { rows } = desk;
  const row = classRow('closer', text);
  const at = rows.findIndex(({ step }) => step === 'closer');
  const next = rows.map((each, i) => (i === at ? row : each));
  commit(desk, at < 0 ? insertAt(rows, gap ?? placeFor(rows, 'class'), row) : next);
  return row.id;
}

/** Use, in the Comment Bank, on a support line: it is picked for this student, and goes back in a comment it was taken
    out of. */
export function putSupport(desk: Desk, line: string, text: string): void {
  pickForStudent(desk, 'support', line);
  const now = readDesk(desk.place);
  if (now && !now.rows.some(({ step }) => step === 'support')) commit(now, withSupport(now, text));
}

export const hasLine = ({ rows }: Desk, kind: ClassLineKind): boolean =>
  rows.some(row => boxOf(row) === 'class' && row.step === LINE_STEPS[kind]);
