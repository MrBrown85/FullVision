import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import { newCompetencyId } from '../../../data-api/mapChanges.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { addFolder } from '../model/competencies.ts';
import { competenciesIn, competencyFile } from '../model/competencyFile.ts';
import { LABELS } from '../model/labels.ts';
import type { Review } from '../model/relink.ts';
import { reviewFile } from '../model/relink.ts';
import css from './Competencies.module.css';
import { CompetencyList } from './CompetencyList.tsx';
import { CompetencySide } from './CompetencySide.tsx';
import parts from './Parts.module.css';
import { Relink } from './Relink.tsx';
import { ReviewCompetencies } from './ReviewCompetencies.tsx';
import { saveFile } from './saveFile.ts';
import { SelectCompetencies } from './SelectCompetencies.tsx';
import type { TabProps } from './TabProps.ts';
import { useMap } from './useMap.ts';

/** The cards open, until the page is reloaded. */
const kept = new Set<string>();

type Doing = 'list' | 'select' | 'relink' | Review;

/** Tells the page while Re-link or a review is in the tab's place. */
function useStep(isStep: boolean, onStep: TabProps['onStep']): void {
  const tell = useEffectEvent(onStep);
  useEffect(() => {
    tell(isStep);
    return () => tell(false);
  }, [isStep]);
}

const BLANK = {
  code: '',
  words: '',
  source: '',
  iCan: [],
  bankId: '',
  folder: '',
  makesFolder: false,
  course: null,
};

/** Competencies: the list in its folders, with the curriculum, How Folders Count and the courses beside it. */
export function CompetenciesTab(props: TabProps) {
  const { of, ask, onStep } = props;
  const editor = useMap(props);
  const [doing, setDoing] = useState<Doing>('list');
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(kept));
  const [fresh, setFresh] = useState('');
  const open = (id: string) => {
    if (!kept.delete(id)) kept.add(id);
    setOpened(new Set(kept));
  };
  const back = () => setDoing('list');
  useStep(doing !== 'list' && doing !== 'select', onStep);
  if (doing === 'relink') return <Relink of={of} map={editor.map} onReview={setDoing} onBack={back} />;
  if (doing === 'select') return <SelectCompetencies editor={editor} onDone={back} />;
  if (doing !== 'list') return <ReviewCompetencies review={doing} ask={ask} onChange={setDoing} onDone={back} />;
  const add = () => {
    const id = newCompetencyId();
    editor.save([{ kind: 'add', id, competency: { ...BLANK, name: LABELS.newCompetency } }]);
    open(id);
    setFresh(id);
  };
  const remove = (competency: ClassCompetency) => void editor.remove([competency]).catch(reportError);
  return (
    <div className={css['body']}>
      <div>
        <Bar {...props} editor={editor} onAdd={add} onFresh={setFresh} onDo={setDoing} />
        {!editor.map.areFoldersOne && editor.map.folders.length > 0 && (
          <p className={parts['hint']}>{LABELS.foldersOnlyGroup}</p>
        )}
        <CompetencyList
          {...{ editor, opened, fresh }}
          classId={of.id}
          onOpen={open}
          onFresh={setFresh}
          onRemove={remove}
        />
      </div>
      <CompetencySide editor={editor} onRelink={() => setDoing('relink')} />
    </div>
  );
}

interface BarProps extends TabProps {
  readonly editor: ReturnType<typeof useMap>;
  readonly onAdd: () => void;
  readonly onFresh: (id: string) => void;
  readonly onDo: (doing: Doing) => void;
}

function Bar(props: BarProps) {
  const { editor, onDo } = props;
  const { map, save } = editor;
  const hasAny = map.competencies.length > 0;
  const makeFolder = () => {
    const change = addFolder(map, []);
    save([change]);
    props.onFresh(change.id);
  };
  return (
    <div className={parts['between']}>
      <p className={parts['hint']}>{hasAny ? LABELS.dragHint : LABELS.noneHint}</p>
      <div className={parts['row']}>
        {hasAny && (
          <button type="button" className={parts['outline']} onClick={() => onDo('select')}>
            {LABELS.select}
          </button>
        )}
        <ImportExport {...props} />
        <button type="button" className={parts['outline']} onClick={makeFolder}>
          {LABELS.addFolder}
        </button>
        <button type="button" className={parts['main']} onClick={props.onAdd}>
          {LABELS.addCompetency}
        </button>
      </div>
    </div>
  );
}

function ImportExport({ of, ask, editor: { map }, onDo }: BarProps) {
  const file = useRef<HTMLInputElement>(null);
  const hasAny = map.competencies.length > 0;
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    const incoming = competenciesIn(await chosen.text());
    if (incoming.length) return onDo(reviewFile(of.id, chosen.name, incoming));
    const message = `No competencies were found in ${chosen.name}. ${LABELS.importNeeds}`;
    await ask({ title: LABELS.nothingToImport, message, yes: LABELS.ok });
  };
  const exports = {
    name: LABELS.exportCompetencies,
    icon: 'download' as const,
    note: LABELS.exportNote,
    onChoose: () => saveFile(competencyFile(of.name, map), 'text/csv'),
  };
  return (
    <>
      <ActionMenu
        label={LABELS.importExport}
        actions={[
          ...(hasAny ? [exports] : []),
          {
            name: LABELS.importCompetencies,
            icon: 'upload',
            note: LABELS.importNote,
            onChoose: () => file.current?.click(),
          },
        ]}
      >
        {LABELS.importExport} <Icon name="chevron" />
      </ActionMenu>
      <input
        ref={file}
        type="file"
        accept=".csv,.txt"
        hidden
        aria-label={LABELS.importCompetencies}
        onChange={({ currentTarget: box }) => {
          read(box.files?.[0]).catch(reportError);
          box.value = '';
        }}
      />
    </>
  );
}
