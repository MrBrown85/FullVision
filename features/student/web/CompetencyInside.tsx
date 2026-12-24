import { useEffect, useState } from 'react';
import { askForWording } from '../../../data-api/competencyScores.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import type { CompetencyRow } from '../model/competencies.ts';
import type { CompetencyInside as Inside } from '../model/evidence.ts';
import { readCompetencyInside } from '../model/evidence.ts';
import { LABELS } from '../model/labels.ts';
import css from './CompetencyInside.module.css';
import { LevelByHand } from './LevelByHand.tsx';
import { NoteMark } from './NoteMark.tsx';
import type { CompetencyView } from './useCompetencyView.ts';
import { useWays } from './ways.ts';

/** An open competency: what the student can do, the scores and observations behind the level, and the facts of it. */
export function CompetencyInside({ row, view }: { readonly row: CompetencyRow; readonly view: CompetencyView }) {
  const { classId, studentId } = useWays();
  const inside = useDoor(() => readCompetencyInside(classId, studentId, row.id, row.word, ...view.uncovered));
  const { awaitsWording } = inside;
  // Tried again each time one is opened: without the internet it doesn't come.
  useEffect(() => {
    if (awaitsWording) askForWording();
  }, [awaitsWording]);
  return (
    <div className={css['inside']}>
      <div className={css['column']}>
        {row.word || row.badge.level ? <Now inside={inside} /> : null}
        <Evidence inside={inside} name={row.name} onShow={view.onShow} />
      </div>
      <div className={css['column']}>
        <Facts of={row.facts} />
        {inside.byType.length > 0 && <WhereItShows byType={inside.byType} />}
      </div>
      <div className={css['whole']}>
        <LevelByHand
          id={row.id}
          byHand={inside.byHand}
          isOpen={view.setting === row.id}
          onOpen={isOpen => view.onSetting(isOpen ? row.id : null)}
        />
      </div>
    </div>
  );
}

function Now({ inside }: { readonly inside: Inside }) {
  const { nowLabel, canDo, next } = inside;
  if (!canDo && !next) return null;
  return (
    <div className={css['now']}>
      {canDo && (
        <p>
          <b>{nowLabel}</b> {canDo}
        </p>
      )}
      {next && (
        <p>
          <b>{LABELS.nextStep}</b> {next}
        </p>
      )}
    </div>
  );
}

function Evidence(props: { readonly inside: Inside; readonly name: string; readonly onShow: (key: string) => void }) {
  const { noteBox } = useWays();
  // One button is both, so the keyboard is back on it after Done.
  const [isWriting, setIsWriting] = useState(false);
  const { explained, evidence, mapLineId } = props.inside;
  return (
    <>
      <p className={css['explained']}>{explained}</p>
      <ul className={css['evidence']} aria-label={`Evidence for ${props.name}, newest first`}>
        {evidence.map(line => (
          <li key={line.key}>
            {line.kind === 'score' ? <Score line={line} /> : <Note line={line} onShow={() => props.onShow(line.key)} />}
          </li>
        ))}
        {!evidence.length && <li className={css['none']}>{LABELS.noEvidence}</li>}
      </ul>
      {isWriting && noteBox(mapLineId)}
      <button type="button" className={css['add']} aria-expanded={isWriting} onClick={() => setIsWriting(!isWriting)}>
        {isWriting ? LABELS.done : LABELS.addObservation}
      </button>
    </>
  );
}

type Line = Inside['evidence'][number];

function Score({ line }: { readonly line: Extract<Line, { kind: 'score' }> }) {
  const { assessmentPage } = useWays();
  const { assessmentId, score, level, title, day } = line;
  const about = (
    <>
      <span className={css['score']} data-level={level}>
        {score}
      </span>
      <span className={css['title']}>{title}</span>
      <span className={css['day']}>{day}</span>
    </>
  );
  if (!assessmentId) return <div className={css['line']}>{about}</div>;
  return (
    <a className={css['line']} href={assessmentPage(assessmentId)} title={LABELS.openInAssignments}>
      {about}
    </a>
  );
}

/** An observation. A press opens it on Observations. A private one says nothing until Show. */
function Note({ line, onShow }: { readonly line: Extract<Line, { kind: 'note' }>; readonly onShow: () => void }) {
  const { showTab } = useWays();
  return (
    <div className={css['note']}>
      <button
        type="button"
        className={css['line']}
        title={line.text || undefined}
        onClick={() => showTab('evidence', line.id)}
      >
        <NoteMark type={line.type} />
        <span className={css['words']}>
          <b>{line.typeName}</b>
          {line.isPrivate && <span className={css['day']}>{LABELS.privateTag}</span>}
          <span className={css['title']}>{line.isCovered ? SHARED.hidden : line.first}</span>
        </span>
        <span className={css['day']}>{line.day}</span>
      </button>
      {line.isPrivate && (
        <button type="button" className={css['show']} onClick={onShow}>
          {line.isCovered ? SHARED.show : SHARED.hide}
        </button>
      )}
    </div>
  );
}

const WhereItShows = ({ byType }: { readonly byType: Inside['byType'] }) => (
  <div className={css['where']}>
    <h4>{LABELS.whereItShows}</h4>
    {byType.map(({ name, count, text, level, fill, said }) => (
      <div key={name} className={css['type']}>
        <span>
          <b>{name}</b> <small>· {count}</small>
        </span>
        <span className={css['track']} role="img" aria-label={said} data-level={level}>
          <span style={{ width: `${fill}%` }} />
        </span>
        <b>{text}</b>
      </div>
    ))}
  </div>
);

const Facts = ({ of }: { readonly of: CompetencyRow['facts'] }) => (
  <dl className={css['facts']}>
    {of.map(({ name, value, note }) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>
          <b>{value}</b>
          {note && <span>{note}</span>}
        </dd>
      </div>
    ))}
  </dl>
);
