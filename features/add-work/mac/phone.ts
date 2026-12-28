// The iPhone's Add Work. It is the Mac's, held in the same place, but for this: the named pieces of a scan are checked
// before they leave it, so the teacher can go back and cut it again; and a name read off a page is offered.
import { matchFileName } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { lookOf } from '../../../data-api/madePages.ts';
import type { Choice, ChoiceMade } from '../model/choices.ts';
import { nameOn } from '../model/nameRead.ts';
import type { AddWorkPage } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import type { Pile } from '../model/pile.ts';
import { pieceMatched } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import type { Matched } from '../model/scanMoves.ts';
import { matchedPieces } from '../model/scanMoves.ts';
import { piecesGone, runsOf, whichPiece } from '../model/scan.ts';
import type { PieceShown } from '../model/split.ts';
import { noticed, studentsOn, workFor } from '../model/where.ts';
import { fileDid, pressed, workChosen } from './acts.ts';
import type { Held } from './held.ts';
import { beingReadOf, changePile, changeWork, heldWork, placesOf } from './held.ts';
import { pieceFileId, piecesMatched, piecesTaken, scanClosed, splitNow } from './scanActs.ts';
import type { Cutting } from './scanHeld.ts';
import type { AddWorkShown } from './shown.ts';
import { readAddWorkShown } from './shown.ts';

/** Whose name is read at the top of a piece's first page. */
interface PieceName {
  /** That page, in the scan. */
  readonly first: number;
  /** Its picture, to read. '' once it has been, or when somebody is on the piece. */
  readonly toRead: string;
  /** Only ever offered: a tap puts it on. */
  readonly studentId: StudentId | null;
  readonly name: string;
}

/** The first page of waiting pages, small. */
interface PhonePicture {
  readonly fileId: string;
  readonly thumb: string;
}

export interface PhoneAddWork {
  readonly title: string;
  readonly shown: AddWorkShown;
  /** The students with the scan's named pieces on them too. Null until those can go. */
  readonly check: AddWorkPage | null;
  readonly names: readonly PieceName[];
  readonly pictures: readonly PhonePicture[];
  /** "Check the 5 Pieces" */
  readonly checkWords: string;
  /** "2 pieces have no name yet. They stay on the scan." */
  readonly unnamed: string;
  /** What leaving would lose: "3 pieces are waiting." '' for nothing. */
  readonly loses: string;
}

const pieces = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? `piece ${one}` : `pieces ${many}`}`;

/** The words were written for a computer. */
const onPhone = (words: string): string =>
  words.replaceAll('This computer', 'This phone').replace('Click one to keep it', 'Tap one to keep it');

/** The teacher's choices for pieces still on the scan. */
const withPicks = (pile: Pile, picks: readonly ChoiceMade[]): Pile => ({
  ...pile,
  picks: pile.picks.map(
    pick => picks.find(({ studentId }) => pick.forId === null && studentId === pick.studentId) ?? pick,
  ),
});

/** What is waiting, with the named pieces on their students as they will be. */
function withPieces(held: Held): Adding {
  const split = splitNow();
  if (!split?.page.mayMatch) return held.adding;
  const pile = matchedPieces(split.ask).matched.reduce((now, piece) => {
    const file = { id: pieceFileId(split.own, piece), name: piece.name, pages: piece.nos.length, refusal: '' };
    return pieceMatched(now, file, piece.studentId, piece.nos[0] ?? 1);
  }, held.adding.pile);
  return { ...held.adding, pile: withPicks(noticed(placesOf(held), pile), split.cut.picks) };
}

function pieceNames(held: Held, cut: Cutting, all: readonly PieceShown[]): readonly PieceName[] {
  const classIds = placesOf(held).map(({ classId }) => classId);
  const students = studentsOn(placesOf(held));
  return all.map(({ first, studentId }) => {
    const page = cut.pages.get(first);
    const photo = page && !studentId ? lookOf(page).photo : '';
    const words = cut.words.get(photo);
    const found = words ? nameOn(words, line => matchFileName(classIds, line)) : null;
    const student = students.find(each => each.studentId === found);
    const isFree = student && !all.some(piece => piece.studentId === found);
    return {
      first,
      toRead: words ? '' : photo,
      studentId: isFree ? student.studentId : null,
      name: isFree ? student.name : '',
    };
  });
}

function picturesOf({ pages, scan }: Held): readonly PhonePicture[] {
  const files = [...pages].map(([fileId, [page]]) => ({ fileId, page }));
  const cut = scan?.cut;
  const sheets = cut ? [...cut.pages].map(([no, page]) => ({ fileId: pieceFileId(scan, { nos: [no] }), page })) : [];
  return [...files, ...sheets].flatMap(({ fileId, page }) => (page ? { fileId, thumb: lookOf(page).thumb } : []));
}

function saidOnPhone(shown: AddWorkShown): AddWorkShown {
  const { page, scan } = shown;
  const split = scan?.split;
  return {
    ...shown,
    page: { ...page, after: onPhone(page.after) },
    scan: split ? { ...scan, split: { ...split, page: { ...split.page, blanks: onPhone(split.page.blanks) } } } : scan,
  };
}

/** Null when Add Work isn't open. */
export function readPhoneAddWork(): PhoneAddWork | null {
  const held = heldWork();
  const shown = readAddWorkShown();
  if (!held || !shown) return null;
  const { classId, assessmentId } = held.first;
  const split = splitNow();
  const { named = 0, toName = 0 } = split?.page ?? {};
  const mayGo = split?.page.mayMatch && !split.cut.turning.length;
  return {
    title: readAssessment(classId, assessmentId)?.title || 'Untitled',
    shown: saidOnPhone(shown),
    check: mayGo ? readAddWork(placesOf(held), withPieces(held), beingReadOf(held)) : null,
    names: split ? pieceNames(held, split.cut, split.page.pieces) : [],
    pictures: picturesOf(held),
    checkWords: named === 1 ? 'Check the 1 Piece' : `Check the ${named} Pieces`,
    unnamed: toName
      ? `${pieces(toName, 'has', 'have')} no name yet. ${toName === 1 ? 'It stays' : 'They stay'} on the scan.`
      : '',
    loses: shown.scan?.loses || shown.page.loses,
  };
}

/** The words read at the top of a page, by its picture. */
export const phoneNameRead = (photo: string, words: readonly string[]): void =>
  changeWork(({ scan }) =>
    scan?.cut ? { scan: { ...scan, cut: { ...scan.cut, words: new Map(scan.cut.words).set(photo, words) } } } : {},
  );

/** What to do for a student who has work in, from either list. */
export function phoneWorkChosen(studentId: StudentId, choice: Choice): void {
  const now = heldWork();
  const student = now && studentsOn(placesOf(now)).find(each => each.studentId === studentId);
  if (!student || now.isRunning) return;
  workChosen(studentId, null, choice);
  const pick = { studentId, forId: null, seen: workFor(student)?.seen ?? null, choice };
  changeWork(({ scan }) => {
    if (!scan?.cut) return {};
    const others = scan.cut.picks.filter(each => each.studentId !== studentId);
    return { scan: { ...scan, cut: { ...scan.cut, picks: [...others, pick] } } };
  });
}

/** The piece with this name, while it is on the scan. */
function onScan(fileId: string) {
  const split = splitNow();
  const piece = split && matchedPieces(split.ask).matched.find(each => pieceFileId(split.own, each) === fileId);
  return piece ? { split, piece } : null;
}

function pieceMoved({ split, piece }: NonNullable<ReturnType<typeof onScan>>, studentId: StudentId): void {
  const moved: Matched = { ...piece, studentId };
  // The class list names no piece once one has gone, so the names it gave are put on.
  const fromList = split.page.pieces.filter(({ isFromList }) => isFromList);
  const names = new Map([...split.cut.scan.names, ...fromList.map(each => [each.first, each.studentId] as const)]);
  const scan = { ...split.cut.scan, names };
  const left = piecesGone(scan, [whichPiece(scan, piece.nos[0] ?? 0)]);
  piecesTaken([moved], { scan: left, said: '' });
  if (!runsOf(left).length) scanClosed();
}

/** Waiting pages, moved to another student. */
export function phoneFileMoved(fileId: string, to: StudentId): void {
  const found = heldWork()?.isRunning ? null : onScan(fileId);
  if (found) pieceMoved(found, to);
  else fileDid('move', fileId, to);
}

/** Waiting pages, taken off. A piece is on the scan still, with no name. */
export function phoneFileOff(fileId: string): void {
  const found = heldWork()?.isRunning ? null : onScan(fileId);
  const no = found?.piece.nos[0];
  if (!no) return fileDid('takeOff', fileId, '');
  changeWork(({ scan }) => {
    if (!scan?.cut) return {};
    const names = new Map(scan.cut.scan.names).set(no, null);
    return { scan: { ...scan, cut: { ...scan.cut, scan: { ...scan.cut.scan, names } } } };
  });
}

/** Adds what the check shows: the named pieces leave the scan once the teacher has said yes to what is asked. */
export const phoneCheckedAdded = (): string =>
  pressed('all', withPieces, () => {
    const picks = splitNow()?.cut.picks ?? [];
    piecesMatched();
    changePile(pile => withPicks(pile, picks));
  });
