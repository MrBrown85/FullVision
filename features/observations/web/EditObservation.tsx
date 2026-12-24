import type { KeyboardEvent, ReactNode } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import type { ClassId, FollowUpId } from '../../../data-api/ids.ts';
import type { NewStarter } from '../../../data-api/observations.ts';
import { changeObservation } from '../../../data-api/observations.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import type { OpenNote } from '../model/edit.ts';
import { changeable, isChanged } from '../model/edit.ts';
import { LABELS } from '../model/labels.ts';
import { refusedWords } from '../model/note.ts';
import css from './EditObservation.module.css';
import { EditRow } from './EditRow.tsx';
import { FollowUpsPanel } from './FollowUps.tsx';
import { TypeChips } from './TypeChips.tsx';

interface Props {
  readonly classId: ClassId;
  readonly open: OpenNote;
  /** Shows a private note's words. */
  readonly onShow: () => void;
  readonly onFollowUp: (id: FollowUpId | null, from: HTMLElement) => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
  /** It has closed, and fades out. */
  readonly isLeaving: boolean;
}

/** One student's copy of a note, open to change. Nothing is saved until Save. */
export function EditObservation(props: Props) {
  const { classId, open, onClose } = props;
  const { note, card } = open;
  const { words, now, set, save, problem, hasChanged } = useEdit(props);
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen={!props.isLeaving}
      isDismissable={!hasChanged}
      onOpenChange={onClose}
    >
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''} aria-label={`${LABELS.editFor} ${card.name}`}>
          <div className={css['band']}>
            <TypeChips chosen={now.type} onChoose={type => set({ type })} />
            <span className={css['when']}>{open.when}</span>
          </div>
          <div className={css['head']}>
            <b>{card.name}</b> {card.others}
          </div>
          <Notice notice={open.notice} />
          {card.isCovered ? (
            <p>
              <PrivateWords name={card.name} text="" isCovered onToggle={props.onShow} />
            </p>
          ) : (
            <Words box={words} text={now.text} onType={text => set({ text })} onSave={save} />
          )}
          <EditRow classId={classId} note={note} now={now} set={set} />
          {problem && (
            <p role="alert" className={css['problem']}>
              {problem}
            </p>
          )}
          <FollowUpsPanel shown={card.followUps} isCovered={card.isCovered} onOpen={props.onFollowUp} />
          <Foot onDelete={props.onDelete}>
            <button type="button" className={css['cancel']} onClick={onClose}>
              {SHARED.cancel}
            </button>
            <button type="button" className={css['save']} onClick={save}>
              {LABELS.save}
            </button>
          </Foot>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** What it is being changed to, and saving that. */
function useEdit({ classId, open: { note }, onClose }: Props) {
  const [was] = useState(() => changeable(note));
  const [now, setNow] = useState(was);
  const [problem, setProblem] = useState('');
  const words = useRef<HTMLTextAreaElement>(null);
  const set = (more: Partial<NewStarter>) => setNow({ ...now, ...more });
  const save = () => {
    if (!now.text.trim()) return words.current?.focus();
    if (!isChanged(was, now)) return onClose();
    const saved = changeObservation(classId, note.studentId, note.id, now);
    if (saved === 'no room') setProblem(refusedWords(saved));
    else onClose();
  };
  return { words, now, set, save, problem, hasChanged: isChanged(was, now) };
}

const Notice = ({ notice }: Pick<OpenNote, 'notice'>) =>
  notice && (
    <p className={css['notice']} role="note">
      <b>{notice[0]}</b> {notice[1]}
    </p>
  );

/** The cursor starts after them. */
function Words(props: {
  readonly box: React.RefObject<HTMLTextAreaElement | null>;
  readonly text: string;
  readonly onType: (text: string) => void;
  readonly onSave: () => void;
}) {
  const { box, text } = props;
  useLayoutEffect(() => {
    const words = box.current;
    words?.focus();
    words?.setSelectionRange(words.value.length, words.value.length);
  }, [box]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    props.onSave();
  };
  return (
    <textarea
      ref={box}
      className={css['words']}
      aria-label={LABELS.text}
      value={text}
      onChange={event => props.onType(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

const Foot = ({ onDelete, children }: { readonly onDelete: () => void; readonly children: ReactNode }) => (
  <footer className={css['foot']}>
    <button type="button" className={css['delete']} onClick={onDelete}>
      <Icon name="trash" />
      {LABELS.delete}
    </button>
    <span className={css['keys']}>{LABELS.editKeys}</span>
    {children}
  </footer>
);
