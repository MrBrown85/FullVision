import type { ReactNode } from 'react';
import { useState } from 'react';
import { readCourseName, readSharedStep } from '../../../data-api/commentFacts.ts';
import { sayClassLine } from '../model/act.ts';
import type { ClassLineKind } from '../model/classLines.ts';
import { hasLine, languageMenu, saveForClass, supportMenu } from '../model/classLines.ts';
import { menuTip } from '../model/lineWords.ts';
import { lineForClass, lineIn } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { Fact } from '../model/facts.ts';
import { mayUseLine } from '../model/moreBoxes.ts';
import css from './FactRow.module.css';
import { LineEditor } from './LineEditor.tsx';
import { LineMenu } from './LineMenu.tsx';
import { SentenceLine } from './SentenceLine.tsx';
import { useWriting } from './writing.ts';

/** One of the class's lines, and the comment's sentence of it. */
export function ClassLineFact({ fact, kind }: { readonly fact: Fact; readonly kind: ClassLineKind }) {
  const { desk } = useWriting();
  const [isEditing, setIsEditing] = useState(false);
  const isTyped = kind === 'closing' || kind === 'late';
  const edit = () => setIsEditing(true); // the line's box, or its menu
  const canSay = mayUseLine(desk, kind) && !hasLine(desk, kind);
  return (
    <div className={css['wrap']} data-list data-fact={fact.id}>
      <div className={css['fact']}>
        <span className={css['name']}>
          <span className={css['title']}>{fact.name}</span>
          {fact.quote && !(isTyped && isEditing) && <span>{fact.quote}</span>}
        </span>
        {canSay && !(isTyped && isEditing) && (
          <button type="button" className={css['say']} onClick={() => sayClassLine(desk, kind)}>
            {LABELS.sayThis}
          </button>
        )}
        {isTyped && !isEditing && (
          <button type="button" className={css['button']} onClick={edit}>
            {fact.quote ? LABELS.change : lineForClass(fact.name)}
          </button>
        )}
        {!isTyped && <MenuFor kind={kind} isOpen={isEditing} onOpen={setIsEditing} />}
        {isTyped && isEditing && <Editor fact={fact} kind={kind} onClose={() => setIsEditing(false)} />}
      </div>
      {fact.lines.map(line => (
        <SentenceLine key={line.key} line={line} onClassLine={edit} />
      ))}
    </div>
  );
}

function MenuFor(props: {
  readonly kind: 'support' | 'language';
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}): ReactNode {
  const { kind, isOpen, onOpen } = props;
  const { desk } = useWriting();
  const menu = kind === 'support' ? supportMenu(desk) : languageMenu(desk);
  const name = kind === 'support' ? 'Support Line' : 'Language Goal';
  return (
    <LineMenu kind={kind} name={name} tip={menuTip(desk, kind, menu)} menu={menu} isOpen={isOpen} onOpen={onOpen} />
  );
}

/** The closing sentence shows the next step the class shares while it is written. */
function Editor(props: { readonly fact: Fact; readonly kind: 'closing' | 'late'; readonly onClose: () => void }) {
  const { fact, kind } = props;
  const { desk } = useWriting();
  const { classId, report } = desk.place;
  const shared = kind === 'closing' ? readSharedStep(classId, String(report)) : null;
  return (
    <>
      {shared && (
        <p className={css['shared']}>
          <b>{LABELS.sharedStep}</b> {shared.text} <span>{shared.count}</span>
        </p>
      )}
      <LineEditor
        label={lineIn(fact.name, readCourseName(classId))}
        text={fact.quote}
        onSave={text => saveForClass(desk, kind, text)}
        onClose={props.onClose}
      />
    </>
  );
}
