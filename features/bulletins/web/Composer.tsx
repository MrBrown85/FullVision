import type { Ref, RefObject } from 'react';
import { useId, useImperativeHandle, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { letGoOfFiles } from '../../../data-api/bulletinFiles.ts';
import type { BulletinId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Box } from '../model/box.ts';
import { boxShown, ended, losesWork } from '../model/box.ts';
import { LABELS } from '../model/labels.ts';
import { post, saveEdit, setBox } from '../model/boxes.ts';
import { addFiles, useBox } from './boxes.ts';
import css from './Composer.module.css';
import { ComposerForm } from './ComposerForm.tsx';

/** What a press outside the box, or a link, does to it. */
export interface ComposerWays {
  /** Opens it with the keyboard in the words. */
  readonly open: () => void;
  /** Gives the keyboard to the shut box, when nothing else has it. */
  readonly rest: () => void;
}

/** What gives the keyboard to a part of the box, once it is drawn. */
function useWays(root: RefObject<HTMLDivElement | null>) {
  const go = (selector: string) => root.current?.querySelector<HTMLElement>(selector)?.focus();
  return {
    toWords: () => go('textarea'),
    toLink: () => go('[data-part="link"] input'),
    toFiles: () => go('[data-part="file"]'),
    rest: () => {
      const { activeElement } = document;
      if (!activeElement || activeElement === document.body) go('[data-part="write"], textarea');
    },
  };
}

/** The box, and what each of its buttons does. */
function useComposer(classId: ClassId, onRefused: Props['onRefused']) {
  const box = useBox(classId);
  const root = useRef<HTMLDivElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const go = useWays(root);
  const [cancelled, setCancelled] = useState<Box | null>(null);
  const change = (next: (now: Box) => Box) => flushSync(() => setBox(classId, next));
  const open = (more: Partial<Box> = {}) => {
    setCancelled(null);
    change(now => ({ ...now, ...more, isOpen: true }));
  };
  const write = () => {
    open();
    go.toWords();
  };
  const openLink = () => {
    open({ words: { ...box.words, hasLink: true } });
    go.toLink();
  };
  const cancel = () => {
    setCancelled(losesWork(classId, box) ? box : null);
    change(ended);
    go.rest();
  };
  const send = () => {
    let sending = Promise.resolve();
    flushSync(() => {
      sending = box.editing ? saveEdit(classId, box.editing, onRefused) : post(classId);
    });
    go.rest();
    // With a file the box shuts only once it is up.
    sending.then(() => setTimeout(go.rest, 0)).catch(reportError);
  };
  const undo = () => {
    if (cancelled) change(() => cancelled);
    setCancelled(null);
    go.toWords();
  };
  const forget = () => {
    if (cancelled) letGoOfFiles(cancelled.files);
    setCancelled(null);
  };
  return { box, root, files, go, isCancelled: cancelled !== null, change, write, openLink, cancel, send, undo, forget };
}

interface Props {
  readonly classId: ClassId;
  readonly ref: Ref<ComposerWays>;
  /** An edit the server refused while another was open. */
  readonly onRefused: (id: BulletinId, why: string) => void;
}

/** The box at the top of Bulletins: one bar until it is opened, then all of a bulletin. */
export function Composer({ classId, ref, onRefused }: Props) {
  const { box, root, files, go, ...does } = useComposer(classId, onRefused);
  const shown = useDoor(() => boxWords(classId, box));
  useImperativeHandle(ref, () => ({ open: does.write, rest: go.rest }));
  const chooseFiles = () => files.current?.click();
  return (
    <div ref={root} className={css['place']}>
      {box.isOpen ? (
        <ComposerForm
          box={box}
          shown={shown}
          onChange={does.change}
          onFile={chooseFiles}
          onLink={does.openLink}
          onRemoved={go.toFiles}
          onCancel={does.cancel}
          onSend={does.send}
        />
      ) : (
        <Bar
          className={shown.className}
          onWrite={does.write}
          onLink={does.openLink}
          onFile={() => {
            does.write();
            chooseFiles();
          }}
        />
      )}
      <FileChooser input={files} onChoose={chosen => void addFiles(classId, chosen).catch(reportError)} />
      {/* What it says beside Undo waits on the owner. */}
      {does.isCancelled && <UndoMessage words="" onUndo={does.undo} onGone={does.forget} />}
    </div>
  );
}

let last: { readonly key: string; readonly shown: ReturnType<typeof boxShown> } | null = null;
/** The same object until it says something else, so React can compare it. */
function boxWords(classId: ClassId, box: Box) {
  const shown = boxShown(classId, box);
  const key = JSON.stringify(shown);
  if (last?.key !== key) last = { key, shown };
  return last.shown;
}

function Bar(props: {
  readonly className: string;
  readonly onWrite: () => void;
  readonly onFile: () => void;
  readonly onLink: () => void;
}) {
  return (
    <div className={css['bar']}>
      <button type="button" data-part="write" className={css['write']} onClick={props.onWrite}>
        {LABELS.writeTo} {props.className}…
      </button>
      <button type="button" className={css['tinted']} onClick={props.onFile}>
        {LABELS.addFile}
      </button>
      <button type="button" className={css['tinted']} onClick={props.onLink}>
        {LABELS.addLink}
      </button>
    </div>
  );
}

function FileChooser(props: {
  readonly input: RefObject<HTMLInputElement | null>;
  readonly onChoose: (files: readonly File[]) => void;
}) {
  const id = useId();
  return (
    <input
      ref={props.input}
      id={id}
      type="file"
      hidden
      multiple
      accept="image/*,.heic,.heif,application/pdf"
      aria-label={LABELS.addFile}
      onChange={event => {
        const chosen = [...(event.target.files ?? [])];
        event.target.value = ''; // so the same one can be chosen again
        if (chosen.length) props.onChoose(chosen);
      }}
    />
  );
}
