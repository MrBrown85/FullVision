import { useEffect, useState } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { LevelMeaning } from '../../../data-api/levelWords.ts';
import { askForLevelWords, readLevelWords, saveLevelWords } from '../../../data-api/levelWords.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import parts from './Parts.module.css';
import { useRead } from './useRead.ts';

type Typed = Readonly<Record<number, string>> | null;

/** What each level means for this competency. Write Your Own opens the four to type; printed rubrics use the same words. */
export function Levels({ classId, competency }: { readonly classId: ClassId; readonly competency: ClassCompetency }) {
  const levels = useRead(() => readLevelWords(classId, competency.id));
  const [typed, setTyped] = useState<Typed>(null);
  useEffect(() => {
    askForLevelWords().catch(reportError);
  }, []);
  const save = () => {
    const words = Object.entries(typed ?? {}).map(([level, text]) => ({ level: Number(level), words: text }));
    saveLevelWords(classId, competency.id, words);
    setTyped(null);
  };
  return (
    <div>
      <div className={parts['between']}>
        <span className={parts['label']}>{LABELS.levels}</span>
        {!typed && (
          <button type="button" className={parts['link']} onClick={() => setTyped({})}>
            {LABELS.writeOwn}
          </button>
        )}
      </div>
      <Lines levels={levels} typed={typed} onType={setTyped} />
      {typed && (
        <div className={parts['between']}>
          <span className={parts['hint']}>{LABELS.leaveLevelEmpty}</span>
          <span className={parts['row']}>
            <button type="button" className={parts['outline']} onClick={() => setTyped(null)}>
              {LABELS.cancel}
            </button>
            <button type="button" className={parts['main']} onClick={save}>
              {LABELS.save}
            </button>
          </span>
        </div>
      )}
    </div>
  );
}

function Lines(props: {
  readonly levels: readonly LevelMeaning[];
  readonly typed: Typed;
  readonly onType: (typed: Typed) => void;
}) {
  const { levels, typed, onType } = props;
  return (
    <div className={css['levels']}>
      {levels.flatMap(({ level, name, words, next }) => [
        <strong key={level}>{name}</strong>,
        typed ? (
          <textarea
            key={`${level}-words`}
            className={`${parts['input']} ${css['wording']}`}
            aria-label={name}
            value={typed[level] ?? words}
            onChange={event => onType({ ...typed, [level]: event.target.value })}
          />
        ) : (
          <span key={`${level}-words`}>
            {words}
            {next && (
              <small>
                {LABELS.nextStep} {next}
              </small>
            )}
          </span>
        ),
      ])}
    </div>
  );
}
