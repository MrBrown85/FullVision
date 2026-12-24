import { useEffect, useEffectEvent, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { readPercentSetup, savePercent, undoScale } from '../../../data-api/percentSetup.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { PercentDraft, TypedOver } from '../model/percentDraft.ts';
import { canSavePercent, changeOf, editPercent, isPercentChanged, rebasePercent } from '../model/percentDraft.ts';
import { askDiscard, askPercent } from '../model/percentWords.ts';
import type { TabProps } from './TabProps.ts';

/** Leaving with changes asks first. */
function useGuard(isChanged: boolean, ask: Ask, onGuard: TabProps['onGuard']): void {
  const mayLeave = useEffectEvent(() => {
    const question = askDiscard();
    return ask({ ...question, message: question.words.join('\n'), no: LABELS.keepEditing, isDanger: true });
  });
  const guard = useEffectEvent(onGuard);
  useEffect(() => {
    if (!isChanged) return undefined;
    guard(() => mayLeave());
    return () => guard(null);
  }, [isChanged]);
}

/** The one edit Course Percentage and Points and Proficiency share. Nothing is saved until Save, and leaving asks. */
export function usePercent({ of, ask, say, onGuard }: Pick<TabProps, 'of' | 'ask' | 'say' | 'onGuard'>) {
  const classId: ClassId = of.id;
  const saved = useDoor(() => readPercentSetup(classId));
  const [draft, setDraft] = useState<PercentDraft | null>(null);
  const [lost, setLost] = useState<TypedOver | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  // Another device's change is never written over: what was typed is listed beside it instead.
  if (draft && !isSaving && draft.saved !== saved) {
    const now = rebasePercent(draft, saved);
    setDraft(now.draft);
    if (now.lost) setLost(now.lost);
  }
  const isChanged = draft !== null && isPercentChanged(draft);
  useUnsaved(`class-settings|${of.firstId}|percent`, isChanged);
  useGuard(isChanged, ask, onGuard);
  const save = async () => {
    if (!draft || !canSavePercent(draft)) return;
    const question = askPercent(classId, draft);
    if (question && !(await ask({ ...question, message: question.words.join('\n') }))) return;
    if (readPercentSetup(classId) !== draft.saved) return; // it changed while the question was open
    const change = changeOf(draft);
    setIsSaving(true);
    try {
      if (!(await savePercent(classId, change))) return;
      setDraft(null);
      const { scale } = change;
      if (scale) say(LABELS.markersSaved, () => undoScale(classId, scale, draft.saved.scale));
    } finally {
      setIsSaving(false);
    }
  };
  return {
    saved,
    draft,
    lost,
    isChanged,
    canSave: draft !== null && !isSaving && canSavePercent(draft),
    edit: () => {
      setLost(null);
      setDraft(editPercent(classId));
    },
    change: setDraft,
    cancel: () => setDraft(null),
    dismiss: () => setLost(null),
    save: () => void save().catch(reportError),
  };
}
export type Percent = ReturnType<typeof usePercent>;
