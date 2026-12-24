import { useState } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toFolderId, toSubjectId } from '../../../data-api/ids.ts';
import type { CompetencyEdit } from '../../../data-api/mapChanges.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { cleanCode, sourceSaid } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import { ICanList } from './ICanList.tsx';
import { Levels } from './Levels.tsx';
import parts from './Parts.module.css';
import { SavedInput } from './SavedInput.tsx';
import { Swatches } from './Swatches.tsx';
import type { MapEditor } from './useMap.ts';
import { useSavedAsItGoes } from './useSavedOnLeaving.ts';
import { WhereAppear } from './WhereAppear.tsx';

interface Props {
  readonly classId: ClassId;
  readonly competency: ClassCompetency;
  readonly editor: MapEditor;
  /** Just added: its title is ready to type over. */
  readonly isNew: boolean;
}

/** One competency open: its name, wording, I Can statements and levels, and where it belongs. */
export function CompetencyCard({ classId, competency, editor, isNew }: Props) {
  const { id, name, code } = competency;
  const [isGuiding, setIsGuiding] = useState(false);
  const edit = (to: CompetencyEdit) => {
    editor.save([{ kind: 'edit', id, to }]);
    return undefined;
  };
  const about = `class-settings|competency|${id}`;
  return (
    <div className={css['about']}>
      <div className={css['titles']}>
        <SavedInput
          about={`${about}|name`}
          label={LABELS.title}
          text={name}
          isFirst={isNew}
          save={text => (text.trim() ? edit({ name: text.trim() }) : undefined)}
        />
        <SavedInput
          about={`${about}|code`}
          label={LABELS.code}
          text={code}
          maxLength={6}
          save={text => (cleanCode(text) ? edit({ code: cleanCode(text) }) : undefined)}
        />
      </div>
      <Wording competency={competency} editor={editor} onSave={words => edit({ words })} />
      <ICanList statements={competency.iCan} about={about} onSave={iCan => edit({ iCan })} />
      <Levels classId={classId} competency={competency} />
      <div className={parts['between']}>
        <p className={parts['hint']}>{competency.iCan.length ? LABELS.shownIn : LABELS.noICan}</p>
        <button type="button" className={parts['link']} onClick={() => setIsGuiding(true)}>
          {LABELS.whereAppear}
        </button>
      </div>
      {isGuiding && <WhereAppear {...{ classId, competency }} map={editor.map} onClose={() => setIsGuiding(false)} />}
      <Belongs {...{ competency, editor }} onColour={colour => edit({ colour })} />
    </div>
  );
}

function Wording(props: Pick<Props, 'competency' | 'editor'> & { readonly onSave: (words: string) => void }) {
  const { competency, editor, onSave } = props;
  const [typed, setTyped] = useState<string | null>(null);
  const subject = editor.map.subjects.find(({ id }) => id === competency.subject)?.name ?? '';
  const leave = () => {
    if (typed !== null && typed.trim() !== competency.words) onSave(typed.trim());
    setTyped(null);
  };
  useSavedAsItGoes(leave);
  return (
    <div>
      <div className={parts['between']}>
        <span className={parts['label']}>{LABELS.curricularCompetency}</span>
        {typed === null && (
          <button type="button" className={parts['link']} onClick={() => setTyped(competency.words)}>
            {LABELS.editWording}
          </button>
        )}
      </div>
      {typed === null ? (
        <>
          <p>{competency.words || LABELS.noWording}</p>
          <p className={parts['hint']}>{sourceSaid(competency, subject)}</p>
        </>
      ) : (
        <textarea
          className={`${parts['input']} ${css['wording']}`}
          aria-label={LABELS.curricularCompetency}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- Edit Wording opens it to be typed in
          autoFocus
          value={typed}
          onChange={event => setTyped(event.target.value)}
          onBlur={leave}
          onKeyDown={event => event.key === 'Escape' && setTyped(null)}
        />
      )}
    </div>
  );
}

/** Its folder, its course in a combined class, and its colour. A move that changes a grade asks first. */
function Belongs(props: Pick<Props, 'competency' | 'editor'> & { readonly onColour: (colour: string) => void }) {
  const { competency, editor, onColour } = props;
  const { map, change } = editor;
  const { id, folder, subject } = competency;
  const courses = map.subjects.filter(({ isGone }) => !isGone);
  const move = (to: string) => {
    const into = to === 'none' ? null : toFolderId(to);
    change([{ kind: 'place', ids: [id], folder: into, before: null }]).catch(reportError);
  };
  const setCourse = (to: string) => {
    const [own] = map.subjects.filter(each => each.id === to);
    change([{ kind: 'edit', id, to: { subject: toSubjectId(to), ...(own && { colour: own.colour }) } }]).catch(
      reportError,
    );
  };
  return (
    <div className={css['foot']}>
      {map.folders.length > 0 && (
        <>
          <span className={parts['label']}>{LABELS.folder}</span>
          <Picker
            label={LABELS.folder}
            isSmall
            choices={[{ id: 'none', name: LABELS.none }, ...map.folders]}
            chosen={folder ?? 'none'}
            onChoose={move}
          />
        </>
      )}
      {courses.length > 1 && (
        <>
          <span className={parts['label']}>{LABELS.course}</span>
          <Picker label={LABELS.course} isSmall choices={courses} chosen={subject ?? ''} onChoose={setCourse} />
        </>
      )}
      <Swatches label={LABELS.colour} chosen={competency.colour} onChoose={onColour} />
    </div>
  );
}
