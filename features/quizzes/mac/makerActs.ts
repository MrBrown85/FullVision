// A quiz being made, as the Mac works it: the open question's boxes, the list and its settings. Each answers with all the
// card then shows.
import type { PictureId } from '../../../data-api/ids.ts';
import type { PickedFile } from '../../../data-api/pickedFiles.ts';
import type { AfterDue, QuizCorrections, QuizSettings } from '../../../data-api/quizMade.ts';
import { testAnswer } from '../../../data-api/quizMaking.ts';
import { keepPicture, PICTURE_LIMITS, pictureRefused } from '../../../data-api/quizPictures.ts';
import { loadLevelWording } from '../../../data-api/quizWording.ts';
import type { Talk } from '../../../data-api/talk.ts';
import { startTalk, yesOrCancel } from '../../../data-api/talk.ts';
import { TEST_WORDS } from '../model/kindWords.ts';
import { withBlank, withSentence } from '../model/kinds.ts';
import type { Making } from '../model/making.ts';
import {
  added,
  changePassage,
  closed,
  copied,
  moved,
  opened,
  passageAdded,
  passageMoved,
  passageRemoved,
  removeAsk,
  removed,
  undone,
} from '../model/making.ts';
import { keepMineAsk, takeOffAsk } from '../model/makingWords.ts';
import type { MadeOn } from '../model/problems.ts';
import { withCorrections, withRightAndWrong, withRightAnswers } from '../model/settings.ts';
import { changeMaking, changeOnForm, changeOpen, madeOn, onForm, openQuestion, settleOnForm } from './maker.ts';
import type { QuestionDoes } from './makerDoes.ts';
import { kindOf, questionAfter } from './makerDoes.ts';
import type { MakerShown } from './makerShown.ts';
import { readQuizMaker } from './makerShown.ts';

/** On the open question. */
export function quizQuestionDid(does: QuestionDoes, text: string, at: string): MakerShown | null {
  const form = onForm();
  if (form) changeOpen(question => questionAfter(does, question, text, at, madeOn(form)));
  return readQuizMaker();
}

const LIST = [
  'open',
  'done',
  'add',
  'addPassage',
  'addUnder',
  'copy',
  'up',
  'down',
  'remove',
  'undo',
  'only',
  'showAll',
  'preview',
  'passageTitle',
  'passageText',
  'passageUp',
  'passageDown',
  'passageRemove',
  'takeOff',
  'useOther',
] as const;
export type ListDoes = (typeof LIST)[number];

type Act = (making: Making, key: string, on: MadeOn, text: string) => Making;
type InList = Exclude<ListDoes, 'preview' | 'takeOff' | 'useOther'>;

/** These close the open one first, as Done does. */
const SHUTTING: Partial<Readonly<Record<InList, Act>>> = {
  open: opened,
  done: making => making,
  add: (making, kind, on) => added(making, kindOf(kind), on),
  addPassage: passageAdded,
  addUnder: (making, id, on) => added(making, 'choice', on, id),
  copy: copied,
  up: (making, key) => moved(making, key, -1),
  down: (making, key) => moved(making, key, 1),
  passageUp: (making, id) => passageMoved(making, id, -1),
  passageDown: (making, id) => passageMoved(making, id, 1),
  passageRemove: passageRemoved,
};
const STAYING: Partial<Readonly<Record<InList, Act>>> = {
  remove: removed,
  undo: undone,
  only: (making, id, on) => {
    const only = id === 'none' ? 'none' : (on.competencyIds.find(each => each === id) ?? null);
    return { ...making, only: making.only === only ? null : only };
  },
  showAll: making => ({ ...making, only: null }),
  passageTitle: (making, id, _, title) => changePassage(making, id, { title }),
  passageText: (making, id, _, text) => changePassage(making, id, { text }),
};

/** The preview shows once there is nothing to put right. */
function preview(): void {
  const isOn = onForm()?.isPreview ?? false;
  if (!isOn) changeMaking((making, on, id) => ({ ...closed(making, on, id), undo: null, isTried: false }));
  changeOnForm(() => ({ isPreview: !isOn }));
}

const takeOff = (): void => changeOnForm(({ held }) => ({ held: { ...held, making: null } }));

/** On the list. `key` is a question's or a passage's, a kind to add, or a competency to show. */
export function quizListDid(does: ListDoes, key: string, text: string): MakerShown | null {
  if (does === 'preview') preview();
  else if (does === 'takeOff') takeOff();
  else if (does === 'useOther') settleOnForm(false);
  else {
    const [shutting, staying] = [SHUTTING[does], STAYING[does]];
    if (shutting) changeMaking((making, on, id) => shutting(closed(making, on, id), key, on, text));
    if (staying) changeMaking((making, on) => staying(making, key, on, text));
  }
  return readQuizMaker();
}

const SETTINGS = [
  'tries',
  'counts',
  'shufflesQuestions',
  'shufflesChoices',
  'showsTotal',
  'rightAndWrong',
  'rightAnswers',
  'allowCorrections',
  'pointsBack',
  'afterDue',
  'openUntil',
] as const;
export type SettingDoes = (typeof SETTINGS)[number];

const isOn = (text: string): boolean => text === 'on';
const AFTER: readonly AfterDue[] = ['stop', 'until', 'keep', 'term'];
const BACK: readonly QuizCorrections[] = ['nothing', 'half', 'all'];

const SETS: Readonly<Record<SettingDoes, (settings: QuizSettings, text: string) => QuizSettings>> = {
  tries: (settings, text) => ({ ...settings, tries: Number(text) }),
  counts: (settings, text) => ({ ...settings, counts: text === 'latest' ? 'latest' : 'best' }),
  shufflesQuestions: (settings, text) => ({ ...settings, shufflesQuestions: isOn(text) }),
  shufflesChoices: (settings, text) => ({ ...settings, shufflesChoices: isOn(text) }),
  showsTotal: (settings, text) => ({ ...settings, showsTotal: isOn(text) }),
  rightAndWrong: (settings, text) => withRightAndWrong(settings, isOn(text)),
  rightAnswers: (settings, text) => withRightAnswers(settings, isOn(text)),
  allowCorrections: (settings, text) => withCorrections(settings, isOn(text)),
  pointsBack: (settings, text) => ({ ...settings, corrections: BACK.find(each => each === text) ?? null }),
  afterDue: (settings, text) => ({ ...settings, afterDue: AFTER.find(each => each === text) ?? settings.afterDue }),
  openUntil: (settings, openUntil) => ({ ...settings, openUntil }),
};

export function quizSettingDid(does: SettingDoes, text: string): MakerShown | null {
  changeMaking(making => {
    const { quiz } = making;
    return { ...making, quiz: { ...quiz, settings: SETS[does](quiz.settings, text) } };
  });
  return readQuizMaker();
}

/** Make a Blank: where the cursor goes, counted as the sentence's own places are. Null when there is nothing to make. */
export function quizBlankMade(from: number, to: number): number | null {
  const question = openQuestion();
  const made = question && withBlank(question.blanks.sentence, from, to);
  if (made) changeOpen(now => ({ ...now, blanks: withSentence(now.blanks, made.sentence) }));
  return made ? made.cursor : null;
}

/** How the key marks an answer typed in Test an Answer. '' for none. */
export function quizAnswerTested(typed: string): string {
  const question = openQuestion();
  return question && typed.trim() ? TEST_WORDS[testAnswer(question.short, typed)] : '';
}

/** What a level means on a competency, from BC's bank. */
export const quizWordingWanted = async (): Promise<void> => loadLevelWording();

/* ── What asks first ──────────────────────────────────────────── */

type Asked = { readonly title: string; readonly message: string; readonly yes: string };
async function isSure(talk: Talk, { title, message, yes }: Asked, isDanger: boolean): Promise<boolean> {
  return (await talk.ask(yesOrCancel(title, message, yes, isDanger))).button === 'yes';
}

/** An answered question asks first. */
export const quizQuestionRemoving = (key: string): string =>
  startTalk(async talk => {
    const form = onForm();
    const making = form?.held.making;
    if (!form || !making) return '';
    const asks = removeAsk(making, key, madeOn(form), form.assessmentId);
    if (asks && !(await isSure(talk, asks, true))) return '';
    changeMaking(now => removed(now, key));
    return 'done';
  });

/** A saved quiz asks first. */
export const quizTakingOff = (): string =>
  startTalk(async talk => {
    const held = onForm()?.held;
    if (!held?.making) return '';
    if (held.opened?.isSaved && !(await isSure(talk, takeOffAsk(held.making.quiz), true))) return '';
    takeOff();
    return 'done';
  });

export const quizKeepingMine = (): string =>
  startTalk(async talk => {
    if (!(await isSure(talk, keepMineAsk, false))) return '';
    settleOnForm(true);
    return 'done';
  });

/* ── A picture ────────────────────────────────────────────────── */

interface PictureLimits {
  readonly side: number;
  readonly bytes: number;
  readonly qualities: readonly number[];
}
export const quizPictureLimits = (): PictureLimits => PICTURE_LIMITS;

/** One the app has made smaller, on the open question. A new picture needs words of its own. */
export function quizPictureChosen(file: PickedFile): MakerShown | null {
  const id: PictureId = keepPicture(file);
  changeOpen(question => ({ ...question, picture: { id, description: '' } }));
  return readQuizMaker();
}

/** `why`: type, unreadable, too_large or empty. */
export const quizPictureRefused = (why: string): string => pictureRefused(why);
