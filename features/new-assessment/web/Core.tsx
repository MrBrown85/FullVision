import { useId } from 'react';
import { CORE } from '../../../data-api/newAssessment.ts';
import { loadCoreWords } from '../../../data-api/competencyUse.ts';
import { coreTip, notCounted } from '../model/tips.ts';
import { Tip } from './Tip.tsx';
import { useRest } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import css from './Core.module.css';
import type { Form } from './useNewAssessment.tsx';

/** The Core Competencies it is tagged with. They count toward no grade. */
export function Core({ form }: { readonly form: Form }) {
  const id = useId();
  useRest(); // a tip's words may come after it opens
  const { core } = form.draft;
  const toggle = (code: string) =>
    form.change({ core: core.includes(code) ? core.filter(one => one !== code) : [...core, code] });
  return (
    <div className={css['core']} role="group" aria-labelledby={id}>
      <span id={id} className={css['label']}>
        {LABELS.coreCompetencies}
      </span>
      <div className={css['chips']}>
        {CORE.map(({ code, name, colour }) => (
          <Tip
            key={code}
            words={() => coreTip(form.classId, code, notCounted(form.form))}
            onOpen={() => void loadCoreWords().catch(reportError)}
          >
            <button
              type="button"
              className={css['chip']}
              aria-pressed={core.includes(code)}
              onClick={() => toggle(code)}
            >
              <span className={css['dot']} style={{ color: colour }} />
              {name}
            </button>
          </Tip>
        ))}
      </div>
    </div>
  );
}
