// Today's comment engine, for Write Comments: the bank's sentences, what each needs to be true, and the check of a
// sentence against the marks. It is loaded the first time the page opens, and asks this data layer for a class's facts.
import { fieldsOf, textOf } from '../data-api/check.ts';
import { giveCommentSource } from '../shared/comment-source.ts';
import { noteChoice } from './changes.ts';
import { source } from './commentSource.ts';

/** What FullVision has for one student's report. */
export type Facts = CbFacts;

export type Competency = CbComp;

export type Piece = CbWork;

/** The facts as the bank's sentences read them, for one student. */
export type Context = CbCtx;

export type BankSentence = CbSentence;

/** What a sentence claims, and what it was filled from. */
export type Provenance = CbProv;

/** A sentence with its parts, so its name and pronouns can be said again. */
export type Spoken = CbRaw;

export type Draft = CbDraft;

export type Values = CbValues;

export type RecordedSentence = CbMetaSentence;

export type Stale = CbStale;

export type Pronouns = CbPronouns;

export type ClassLine = CbLine;

type Engine = typeof import('../shared/comment-engine.ts');

let engineIn: Engine | null = null;

let state: 'loading' | 'here' | 'failed' = 'loading';

let asked: Promise<void> | null = null;

export const readEngineState = (): typeof state => state;

/** Loads it, once. After a failure it is asked for again the next time. */
export function loadCommentEngine(): Promise<void> {
  asked ??= import('../shared/comment-engine.ts')
    .then(engine => {
      if (!engine.knowsSensitive()) throw new Error('The course wording is missing.');
      giveCommentSource(source);
      // The teacher's own as this device has them, before a comment is read: one of them in it is known for what it is.
      engine.PersonalBank.install();
      engineIn = engine;
      state = 'here';
      noteChoice();
    })
    .catch(() => {
      asked = null;
      state = 'failed';
      noteChoice();
    });
  return asked;
}

/** Only once `readEngineState` says it is here. */
export function engine(): Engine {
  if (!engineIn) throw new Error('The comment wording has not loaded.');
  return engineIn;
}

export const commentBank = (): Engine['CommentBank'] => engine().CommentBank;

/** What one of a context's slots says: a line of the class's, a skill, a title. '' for nothing. */
export const slotOf = (context: Context, slot: string): string => textOf(fieldsOf(context)[slot]);

export const sentencesOf = (text: string): string[] => engine().CommentRealiser.sentences(text);
