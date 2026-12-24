import { useEffect, useRef, useState } from 'react';
import { may } from '../../../data-api/access.ts';
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import { onChange } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, RubricId } from '../../../data-api/ids.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { AssessmentDraft, FormLink, Stop } from '../model/draft.ts';
import { discardQuestion, isFilledIn, stopOf } from '../model/draft.ts';
import type { Asks, SavedWork } from '../model/afterSave.ts';
import { savedWork } from '../model/afterSave.ts';
import type { AssessmentForm } from '../model/form.ts';
import { another, openEdit, openForm, stopOfForm, withDraft, withNews } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';
import { isWhole, readinessOf } from '../model/ready.ts';
import { startedFrom } from '../model/past.ts';
import type { SaveAs, Saved } from '../model/saving.ts';
import { formSaved, questionsBefore, settled } from '../model/saving.ts';
import type { SaveQuestion } from '../model/questions.ts';
import { rubricQuestion, scoringQuestion, toRubricQuestion } from '../model/questions.ts';

type Change = Partial<AssessmentDraft>;

const DISCARD = { yes: LABELS.discard, no: LABELS.keepEditing, isDanger: true } as const;

/** What the form is for. */
export interface FormFor {
  readonly classId: ClassId;
  readonly link: FormLink;
  /** The work to change. Null for a new one. */
  readonly edit: AssessmentId | null;
  /** Opened to copy it to another class: it starts at Classes. */
  readonly isToCopy?: boolean;
  /** The form as it was left, on a return to it. */
  readonly kept?: AssessmentForm | undefined;
  /** Says what was saved while the form is open, over the page. */
  readonly say?: Asks['say'];
}

const opening = ({ classId, link, edit, kept }: FormFor): AssessmentForm =>
  (kept ?? (edit && openEdit(classId, edit))) || openForm(classId, link);

/** An assessment being filled in, for the class it was opened on. The page asks `mayLeave` before it goes anywhere
    else. */
export function useNewAssessment(about: FormFor) {
  const [form, setForm] = useState(() => opening(about));
  const [said, setSaid] = useState('');
  const { box, ask } = useQuestion();
  const { classId, draft, editing } = form;
  const isTyped = isFilledIn(draft, form.first);
  const stops = useStops(form);
  useEffect(() => onChange(({ data, moved }) => data && setForm(now => withNews(now, moved))), []);
  const change = (change: Change | ((now: AssessmentDraft) => Change)) => {
    // On the latest, which may hold news of the class that is not drawn yet.
    const next = (now: AssessmentForm) =>
      withDraft(now, { ...now.draft, ...(typeof change === 'function' ? change(now.draft) : change) });
    setForm(next);
    setSaid('');
    stops.recheck(next(form));
  };
  const save = useSave({ form, ask, stops, setForm });
  return {
    form,
    classId,
    draft,
    editing,
    isToCopy: about.isToCopy ?? false,
    gone: form.gone,
    ...useClassHere(classId, isTyped),
    box,
    ask,
    /** "Created Lab 1.", until the next change. */
    said,
    isTyped,
    /** Asks before what was typed is lost, wherever the teacher is going. */
    mayLeave: async () => !isTyped || ask({ ...discardQuestion(draft, editing !== null), ...DISCARD }),
    problemAt: stops.problemAt,
    say: about.say ?? (() => {}),
    change,
    ...askedChanges(form, ask, change),
    startFrom: (from: ClassId, id: AssessmentId) => startFrom(change, form, from, id),
    /** Null when it was not saved: a question was answered No, or something is missing. */
    save: async (as: SaveAs): Promise<SavedWork | null> => {
      const saved = await save(as);
      if (!saved) return null;
      const work = savedWork(classId, draft, saved);
      if (as !== 'another') return work;
      setSaid(`Created ${draft.title.trim()}.`);
      setForm(another(openForm(classId), draft));
      titleBox()?.focus();
      return work;
    },
  };
}

const titleBox = () => document.querySelector<HTMLInputElement>('[data-title] input');

/** Fills in what a past one brings, with its title chosen to type over. */
function startFrom(change: (change: Change) => void, form: AssessmentForm, from: ClassId, id: AssessmentId): void {
  change(startedFrom(form, from, id));
  requestAnimationFrame(() => {
    titleBox()?.focus();
    titleBox()?.select();
  });
}

/** Changes that ask first on scored work. */
function askedChanges(form: AssessmentForm, ask: Ask, change: (change: Change) => void) {
  const { draft } = form;
  const askThen = (question: SaveQuestion | null, changes: Change) => {
    const put = (isSure: boolean) => isSure && change(changes);
    if (question) ask({ ...question, isDanger: true }).then(put, reportError);
    else put(true);
  };
  return {
    chooseScoring: (scoring: NewScoring) => askThen(scoringQuestion(form, scoring), { scoring, isAsLast: false }),
    /** Whether this rubric may be put on the form: another one starts unscored. */
    askRubric: async (id: RubricId | null) => {
      const question = id === draft.rubricId ? null : rubricQuestion(form);
      return !question || ask({ ...question, isDanger: true });
    },
    useCompetencyRubric: (rubric: WholeRubric) => {
      const made = { rubric, from: null, keepsEach: false };
      const question = draft.scoring === 'competencies' ? toRubricQuestion(form) : null;
      askThen(question, { made, rubricId: rubric.id, scoring: 'rubric', isAsLast: false });
    },
  };
}

export type Form = ReturnType<typeof useNewAssessment>;

function useClassHere(classId: ClassId, isTyped: boolean) {
  useUnsaved(`new assessment|${classId}`, isTyped);
  const readiness = useDoor(() => (may(classId, 'edit') ? readinessOf(classId) : 'not allowed'));
  return {
    /** Whether work can be added to this class. What is typed stays on screen, and a save says why not. */
    readiness: isTyped ? 'ready' : readiness,
    /** `isWhole` */
    isWhole: useDoor(() => isWhole(classId)),
  };
}

/** What stopped the last save, on the part of the form it is about, until that is put right. */
function useStops(form: AssessmentForm) {
  const [stopped, setStopped] = useState<Stop | null>(null);
  useEffect(() => {
    if (stopped)
      document
        .querySelector<HTMLElement>(
          '[aria-invalid=true], [data-wrong] > button, [data-wrong] [role=tab]:not(:disabled)',
        )
        ?.focus();
  }, [stopped]);
  return {
    stop: setStopped,
    problemAt: (at: Stop['at']) => (stopped?.at === at ? stopped.words : undefined),
    recheck: (next: AssessmentForm) => {
      if (stopped && stopOf(form.classId, next.draft, next.editing && next.first)?.at !== stopped.at) setStopped(null);
    },
  };
}

/** Checks, asks, then saves. Pressed twice in a row is one press: it must not go past what the first stopped to say. */
function useSave(props: {
  readonly form: AssessmentForm;
  readonly ask: Ask;
  readonly stops: ReturnType<typeof useStops>;
  readonly setForm: (change: (now: AssessmentForm) => AssessmentForm) => void;
}) {
  const { form, ask, stops, setForm } = props;
  const stoppedAt = useRef(-Infinity);
  const isSaving = useRef(false);
  const finish = async (as: SaveAs): Promise<Saved | null> => {
    const ready = settled(form);
    const stop = stopOfForm(ready);
    if (stop?.at === 'rubric') {
      stoppedAt.current = performance.now();
      setForm(now => ({ ...now, isRubricLost: false }));
    }
    stops.stop(stop);
    if (stop) return null;
    // One after another: each says what it would do.
    for (const question of questionsBefore(ready, form, as)) if (!(await ask(question))) return null;
    const saved = await formSaved(ready, as);
    stops.stop(saved.stop);
    return saved.stop ? null : saved;
  };
  return async (as: SaveAs): Promise<Saved | null> => {
    if (isSaving.current || performance.now() - stoppedAt.current < 500) return null;
    isSaving.current = true;
    try {
      return await finish(as);
    } finally {
      isSaving.current = false;
    }
  };
}
