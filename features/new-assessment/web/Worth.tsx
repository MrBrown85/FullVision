import { useMemo } from 'react';
import { mayShowFactored } from '../../../data-api/assessmentFields.ts';
import { shareOf } from '../../../data-api/categoryShare.ts';
import { useRest } from '../../../data-api/useDoor.ts';
import { SwitchRow } from '../../../ui/SwitchRow.tsx';
import { needsCategory, workOf } from '../model/draft.ts';
import { factoredHint, shareWords } from '../model/factor.ts';
import { chosenRubric, isBlankSaved, withBlankKept } from '../model/rubricChosen.ts';
import { LABELS } from '../model/labels.ts';
import type { Form } from './useNewAssessment.tsx';
import css from './Worth.module.css';

/** Its share of its category, as it is filled in, and whether students see their points times the Factor. */
export function Worth({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const rest = useRest();
  const share = useMemo(
    // The foot already says when it needs a category.
    () => {
      if (rest < 0 || needsCategory(classId, draft)) return { kind: 'none' as const };
      const settled = isBlankSaved(draft) ? withBlankKept(draft) : draft; // a rubric being written counts already
      return shareOf(classId, workOf(settled), chosenRubric(classId, settled));
    },
    [classId, draft, rest],
  );
  const words = shareWords(share);
  const title = draft.title.trim() || LABELS.thisAssessment;
  return (
    <>
      {words.of && (
        <div>
          {share.kind === 'share' && (
            <div className={css['bar']} aria-hidden="true">
              {share.parts.map((part, at) => (
                <span
                  // Two pieces can have one title, and they come in the class's order.
                  key={`${at} ${part.title}`}
                  data-this={part.isThis || undefined}
                  style={{ flexGrow: part.size }}
                  title={`${part.isThis ? title : part.title || LABELS.untitled}: ${part.words}`}
                />
              ))}
            </div>
          )}
          <p className={css['words']} aria-live="polite">
            {words.share && <b>{words.share}</b>} <span>{words.of}</span>
          </p>
        </div>
      )}
      {mayShowFactored(draft) && (
        <SwitchRow
          label={LABELS.showFactored}
          hint={factoredHint(draft)}
          isOn={draft.showsFactored}
          onChange={showsFactored => change({ showsFactored })}
        />
      )}
    </>
  );
}
