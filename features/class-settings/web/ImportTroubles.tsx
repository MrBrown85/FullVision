import type { ReactNode } from 'react';
import { useState } from 'react';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { nameSaid } from '../model/importMatch.ts';
import { asked, lookSaid, troubleSaid } from '../model/importWords.ts';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Importing } from './useImport.ts';

/** After a fix the cursor goes to the next box, and after the last to Add or Save. */
function goToNextFix(from: HTMLElement): void {
  const all = [...document.querySelectorAll<HTMLElement>('[data-fix]')];
  all[all.indexOf(from) + 1]?.focus();
}

/** The rows that need a look, each with what will happen and a box to fix it. Nothing here stops the import. */
export function ImportTroubles({ importing }: { readonly importing: Importing }) {
  const { plan, fixes, fix } = importing;
  const title = lookSaid(plan);
  if (!title) return null;
  return (
    <div>
      <h3 className={parts['label']}>{title}</h3>
      <p className={parts['hint']}>{IMPORT_LABELS.nothingStops}</p>
      {plan.unnamed.map(({ line, cells }) => (
        <Row key={line} line={line} name={IMPORT_LABELS.noName}>
          <span>
            {IMPORT_LABELS.leftOutRow} <span className={parts['hint']}>{cells.join(' · ')}</span>
          </span>
          <Fix
            label={IMPORT_LABELS.typeName}
            placeholder={IMPORT_LABELS.likeName}
            typed={fixes.get(line)?.name ?? ''}
            onFix={text => fix(line, 'name', text)}
          />
        </Row>
      ))}
      {asked(plan.troubles).map(trouble => {
        const { line, what, text, student } = trouble;
        const { says, after, fix: how } = troubleSaid(trouble, plan);
        const isBorn = how === 'born';
        return (
          <Row key={`${line}|${what}|${text}`} line={line} name={nameSaid(student)}>
            <span>
              {says} <span className={parts['hint']}>{after}</span>
            </span>
            {how && (
              <Fix
                label={isBorn ? IMPORT_LABELS.birthday : IMPORT_LABELS.number}
                placeholder={isBorn ? IMPORT_LABELS.likeBirthday : IMPORT_LABELS.theirNumber}
                typed={fixes.get(line)?.[how] ?? ''}
                onFix={typed => fix(line, how, typed)}
              />
            )}
          </Row>
        );
      })}
    </div>
  );
}

const Row = (props: { readonly line: number; readonly name: string; readonly children: ReactNode }) => (
  <div className={css['trouble']}>
    <span className={parts['hint']}>Row {props.line}</span>
    <strong>{props.name}</strong>
    {props.children}
  </div>
);

function Fix(props: {
  readonly label: string;
  readonly placeholder: string;
  readonly typed: string;
  readonly onFix: (text: string) => void;
}) {
  const { label, placeholder, typed, onFix } = props;
  const [text, setText] = useState(typed);
  return (
    <label>
      {label}
      <input
        className={parts['input']}
        data-fix
        placeholder={placeholder}
        value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) goToNextFix(event.currentTarget);
        }}
        onBlur={() => text.trim() !== typed && onFix(text.trim())}
      />
    </label>
  );
}
