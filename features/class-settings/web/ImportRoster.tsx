import type { DragEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import { ImportReview } from './ImportReview.tsx';
import css from './ImportRoster.module.css';
import type { Read } from './listReader.ts';
import { listReader } from './listReader.ts';
import type { Imported } from './useImport.ts';
import template from './roster-template.csv?url&no-inline';

/** The class list a teacher chooses or drops. It is read on this device, and held only while it is on screen. */
export function useClassList() {
  const [read, setRead] = useState<Read | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [reader] = useState(listReader);
  const take = async (file: File | undefined) => {
    const now = file && (await reader.read(file));
    if (now) setRead(now);
  };
  const cancel = () => {
    reader.stop();
    flushSync(() => {
      setRead(null);
      setIsOpen(false);
    });
    opener.current?.focus();
  };
  const picker = (
    <input
      ref={input}
      type="file"
      accept=".csv,.txt,.tsv,.xlsx,.xls"
      aria-label={LABELS.chooseFile}
      hidden
      onChange={({ currentTarget: box }) => {
        void take(box.files?.[0]).catch(reportError);
        box.value = ''; // so the same file can be chosen again
      }}
    />
  );
  return {
    read,
    isOpen,
    open: () => setIsOpen(true),
    opener,
    picker,
    choose: () => input.current?.click(),
    take,
    cancel,
  };
}
type ClassList = ReturnType<typeof useClassList>;

interface ImportProps {
  readonly classId: ClassId;
  readonly list: ClassList;
  readonly today: string;
  readonly onDone: (imported: Imported) => void;
}

/** Where a class list can be dropped. It lights while a file is over it, and takes the first one. */
function DropPlace(props: { readonly list: ClassList; readonly look: 'big' | 'strip'; readonly children: ReactNode }) {
  const [isOver, setIsOver] = useState(false);
  const over = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsOver(true);
  };
  return (
    <div
      className={css[props.look]}
      data-over={isOver || undefined}
      onDragOver={over}
      onDragLeave={({ currentTarget, relatedTarget }) => {
        if (!(relatedTarget instanceof Node && currentTarget.contains(relatedTarget))) setIsOver(false);
      }}
      onDrop={event => {
        event.preventDefault();
        setIsOver(false);
        void props.list.take(event.dataTransfer.files[0]).catch(reportError);
      }}
    >
      <svg className={css['picture']} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 17v-6M9.5 13.5 12 11l2.5 2.5" />
      </svg>
      {props.children}
    </div>
  );
}

const Template = ({ look }: { readonly look: 'link' | 'button' }) => (
  <a className={css[look]} href={template} download="roster-template.csv">
    {LABELS.downloadTemplate}
  </a>
);
const Guide = ({ today, children }: { readonly today: string; readonly children: string }) => (
  <a
    className={css['link']}
    href={new URL('/help/get-a-class-list-from-myeducation-bc', today).href}
    target="_blank"
    rel="noopener"
  >
    {children}
  </a>
);

const MyEdSteps = ({ today }: { readonly today: string }) => (
  <div>
    <h3>{LABELS.getList}</h3>
    <ol>
      <li>
        In MyEd, open <strong>Gradebook</strong> and choose this class.
      </li>
      <li>
        Choose <strong>Roster</strong> on the left.
      </li>
      <li>
        For birthdays and student numbers, choose your <strong>FullVision</strong> field set above the list. Show Me
        With Pictures makes it, once.
      </li>
      <li>
        Select the printer icon, then <strong>CSV</strong>. It goes to your Downloads folder.
      </li>
    </ol>
    <Guide today={today}>{LABELS.showMe}</Guide>
  </div>
);

/** In place of the table, in a class with no students. */
export function ImportFirst(props: ImportProps & { readonly onType: () => void }) {
  const { list, today, onType } = props;
  if (list.read) return <Chosen key={list.read.turn} {...props} read={list.read} />;
  return (
    <section className={css['first']} aria-label={LABELS.addYourStudents}>
      <DropPlace list={list} look="big">
        <h2 className={css['title']}>{LABELS.addYourStudents}</h2>
        <p>{LABELS.dropFirst}</p>
        <button ref={list.opener} type="button" className={css['main']} onClick={list.choose}>
          {LABELS.chooseFile}
        </button>
        <p className={css['hint']}>{LABELS.notUploaded}</p>
      </DropPlace>
      <div className={css['side']}>
        <MyEdSteps today={today} />
        <div>
          <h3>{LABELS.noList}</h3>
          <p>{LABELS.aboutTemplate}</p>
          <Template look="button" />
        </div>
        <div className={css['few']}>
          <span>{LABELS.aFew}</span>
          <button type="button" className={css['button']} onClick={onType}>
            {LABELS.addStudent}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Under the bar, in a class with students. */
export function ImportAgain(props: ImportProps) {
  const { list, today } = props;
  const choose = useRef<HTMLButtonElement>(null);
  useEffect(() => choose.current?.focus(), []);
  if (list.read) return <Chosen key={list.read.turn} {...props} read={list.read} />;
  return (
    <section className={css['again']} aria-label={LABELS.importRoster}>
      <DropPlace list={list} look="strip">
        <div className={css['words']}>
          <strong>{LABELS.dropAgain}</strong>
          <span className={css['hint']}>
            {LABELS.matched} <Guide today={today}>{LABELS.getMyEdList}</Guide>
          </span>
        </div>
        <Template look="link" />
        <button type="button" className={css['button']} onClick={list.cancel}>
          {LABELS.cancel}
        </button>
        <button ref={choose} type="button" className={css['main']} onClick={list.choose}>
          {LABELS.chooseFile}
        </button>
      </DropPlace>
    </section>
  );
}

/** The file chosen: checked before anything is saved, or why it can't be read. */
function Chosen({ classId, list, read, onDone }: ImportProps & { readonly read: Read }) {
  const [isNaming, setIsNaming] = useState(false);
  const { kind } = read.card;
  if (read.list && (kind === 'read' || isNaming))
    return (
      <ImportReview
        classId={classId}
        fileName={read.fileName}
        list={read.list}
        onAnother={list.choose}
        onCancel={list.cancel}
        onDone={imported => {
          list.cancel();
          onDone(imported);
        }}
      />
    );
  return <Card read={read} list={list} onNames={kind === 'no names' ? () => setIsNaming(true) : null} />;
}

/** Why the file isn't read, and the ways on. */
function Card(props: { readonly read: Read; readonly list: ClassList; readonly onNames: (() => void) | null }) {
  const { read, list, onNames } = props;
  const { title, before, after, hint } = read.card;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <section className={css['card']} role="alert" aria-label={title}>
      <div className={css['cardHead']}>
        <span className={css['mark']} aria-hidden="true">
          !
        </span>
        <h2>{title}</h2>
      </div>
      <p>
        {before}
        <strong>{read.fileName}</strong>
        {after}
      </p>
      <p className={css['hint']}>{hint}</p>
      <div className={css['answers']}>
        {onNames && (
          <button ref={first} type="button" className={css['main']} onClick={onNames}>
            {LABELS.chooseNames}
          </button>
        )}
        <button
          ref={onNames ? undefined : first}
          type="button"
          className={css[onNames ? 'button' : 'main']}
          onClick={list.choose}
        >
          {LABELS.anotherFile}
        </button>
        <button type="button" className={css['button']} onClick={list.cancel}>
          {LABELS.cancel}
        </button>
      </div>
    </section>
  );
}
