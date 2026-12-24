import { useEffect, useState } from 'react';
import { readPageStudents } from '../../../data-api/pageStudents.ts';
import { askForReflections, keepDraft, readDraft, readReflections } from '../../../data-api/reflections.ts';
import type { Reflection } from '../../../data-api/reflections.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { ReflectDraft } from '../model/builder.ts';
import { draftFrom, startDraft } from '../model/builder.ts';
import { reflectCards } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { Builder } from './Builder.tsx';
import parts from './Parts.module.css';
import { ReflectCardView } from './ReflectCardView.tsx';
import { SeeAnswers } from './SeeAnswers.tsx';
import type { TabProps } from './TabProps.ts';
import { useRead } from './useRead.ts';

type Doing = { readonly draft: ReflectDraft } | { readonly answersTo: string } | null;

/** Reflect: each reflection on its card, with its answers or the builder in their place. A half-built one is where the
    teacher left it. */
export function ReflectTab(props: TabProps) {
  const { of } = props;
  const reflections = useDoor(() => readReflections(of.id));
  const [doing, setDoing] = useState<Doing>(() => {
    const draft = draftFrom(readDraft(of.id));
    return draft && { draft };
  });
  useEffect(() => askForReflections(of.id), [of.id]);
  if (!reflections) return <p role="status">{REFLECT_LABELS.loading}</p>;
  const close = () => {
    keepDraft(of.id, '');
    setDoing(null);
  };
  if (doing && 'draft' in doing) return <Builder {...props} start={doing.draft} onClose={close} />;
  if (doing) return <SeeAnswers {...props} id={doing.answersTo} onBack={() => setDoing(null)} />;
  return (
    <Cards
      {...props}
      reflections={reflections}
      onBuild={reflection => setDoing({ draft: startDraft(reflection) })}
      onAnswers={answersTo => setDoing({ answersTo })}
    />
  );
}

function Cards(
  props: TabProps & {
    readonly reflections: readonly Reflection[];
    readonly onBuild: (reflection: Reflection | null) => void;
    readonly onAnswers: (id: string) => void;
  },
) {
  const { of, reflections, onBuild } = props;
  const [grade, setGrade] = useState<number | null>(null);
  const cards = useRead(() => reflectCards(of.id, reflections, grade));
  const students = useDoor(() => readPageStudents(of.id));
  return (
    <div className={parts['stack']}>
      <div className={parts['between']}>
        <div>
          <h2 className={parts['title']}>{REFLECT_LABELS.reflections}</h2>
          <p className={parts['hint']}>{REFLECT_LABELS.about}</p>
        </div>
        <button type="button" className={parts['main']} onClick={() => onBuild(null)}>
          {REFLECT_LABELS.newReflection}
        </button>
      </div>
      {cards.map(card => (
        <ReflectCardView key={card.key} {...props} {...{ card, students }} onGrade={setGrade} />
      ))}
    </div>
  );
}
