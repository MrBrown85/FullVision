import { useEffect } from 'react';
import { readMapColours } from '../../../data-api/classMap.ts';
import { loadCurriculum, readCourse } from '../../../data-api/curriculum.ts';
import { newSubjectId } from '../../../data-api/mapChanges.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { countFolder, countTitle, folderCounts } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import parts from './Parts.module.css';
import { SavedInput } from './SavedInput.tsx';
import { colourOf } from './Swatches.tsx';
import type { MapEditor } from './useMap.ts';

/** Beside the list: the curriculum it is linked to, How Folders Count, and the class's courses. */
export function CompetencySide(props: { readonly editor: MapEditor; readonly onRelink: () => void }) {
  const { editor, onRelink } = props;
  const { courses, subjects } = editor.map;
  useEffect(() => {
    if (courses.length) loadCurriculum().catch(reportError);
  }, [courses.length]);
  const names = useDoor(() => courses.map(key => readCourse(key)?.name ?? '').join('|')).split('|');
  return (
    <div className={css['side']}>
      <Card title={LABELS.curriculumLink}>
        {courses.map((key, at) => (
          <p key={key}>
            <strong>{key}</strong> {names[at] || subjects.find(({ id }) => id === key)?.name}
          </p>
        ))}
        {!courses.length && <p className={parts['hint']}>{LABELS.notLinked}</p>}
        <div>
          <button type="button" className={parts['tinted']} onClick={onRelink}>
            {courses.length ? LABELS.relink : LABELS.linkFirst}
          </button>
        </div>
        {courses.length > 0 && <p className={parts['hint']}>{LABELS.aboutRelink}</p>}
      </Card>
      <FoldersCount editor={editor} />
      <Subjects editor={editor} />
    </div>
  );
}

const WAYS = [
  { id: 'one', name: LABELS.asOne },
  { id: 'each', name: LABELS.each },
] as const;

function FoldersCount({ editor }: { readonly editor: MapEditor }) {
  const { map, change } = editor;
  const { folders, says } = folderCounts(map);
  if (!folders.length) return null;
  return (
    <Card title={LABELS.howFoldersCount}>
      <p className={parts['hint']}>{LABELS.aboutFolders}</p>
      {folders.map(({ folder, isOne, says: about }) => (
        <div key={folder.id} className={css['counts']}>
          <span>
            {folder.name}
            <br />
            <span className={parts['hint']}>{about}</span>
          </span>
          <Segments
            label={`${LABELS.howFoldersCount}: ${folder.name}`}
            kind="toggles"
            segments={WAYS}
            chosen={isOne ? 'one' : 'each'}
            onChoose={way => {
              const changes = way === (isOne ? 'one' : 'each') ? [] : countFolder(map, folder, way === 'one');
              change(changes, countTitle(map, folder, way === 'one', changes)).catch(reportError);
            }}
          />
        </div>
      ))}
      <p className={parts['hint']}>{says}</p>
    </Card>
  );
}

function Subjects({ editor }: { readonly editor: MapEditor }) {
  const { map, save } = editor;
  const colours = readMapColours();
  const add = () =>
    save([
      { kind: 'add subject', id: newSubjectId(), name: LABELS.newSubject, colour: colours[map.subjects.length] ?? '' },
    ]);
  return (
    <Card title={LABELS.subjects}>
      {map.subjects
        .filter(({ isGone }) => !isGone)
        .map(({ id, name, colour }) => (
          <div key={id} className={css['subject']}>
            <span className={css['dot']} style={colourOf(colour)} />
            <SavedInput
              about={`class-settings|subject|${id}`}
              label={LABELS.subjectName}
              text={name}
              save={text => {
                if (text.trim()) save([{ kind: 'subject', id, to: { name: text.trim() } }]);
                return undefined;
              }}
            />
            <button
              type="button"
              aria-label={`${LABELS.deleteSubject}: ${name}`}
              title={LABELS.deleteSubject}
              onClick={() => void editor.dropSubject(id).catch(reportError)}
            >
              ✕
            </button>
          </div>
        ))}
      <button type="button" className={parts['link']} onClick={add}>
        {LABELS.addSubject}
      </button>
    </Card>
  );
}
