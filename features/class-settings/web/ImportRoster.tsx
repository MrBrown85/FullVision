import type { DragEvent, ReactNode, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassListCard } from '../model/classList.ts';
import { readClassList } from '../model/classList.ts';
import { LABELS } from '../model/labels.ts';
import css from './ImportRoster.module.css';

interface Read {
  readonly fileName: string;
  readonly card: ClassListCard;
}

/** The class list a teacher chooses or drops. It is read on this device and goes nowhere: only what is said of it is
    held, and only while it is on screen. */
export function useClassList() {
  const [read, setRead] = useState<Read | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const take = async (file: File | undefined) => {
    if (!file) return;
    // A folder has no words in it, so it reads as empty.
    const text = await file.text().catch(() => '');
    setRead({ fileName: file.name, card: readClassList(file.name, text, null) });
  };
  const cancel = () => {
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

const Template = ({ today, look }: { readonly today: string; readonly look: 'link' | 'button' }) => (
  <a className={css[look]} href={new URL('/roster-template.csv', today).href} download="roster-template.csv">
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

/** In place of the table, in a class with no students. */
export function ImportFirst({ list, today }: { readonly list: ClassList; readonly today: string }) {
  if (list.read) return <Card read={list.read} list={list} today={today} />;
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
              For birthdays and student numbers, choose your <strong>FullVision</strong> field set above the list. Show
              Me With Pictures makes it, once.
            </li>
            <li>
              Select the printer icon, then <strong>CSV</strong>. It goes to your Downloads folder.
            </li>
          </ol>
          <Guide today={today}>{LABELS.showMe}</Guide>
        </div>
        <div>
          <h3>{LABELS.noList}</h3>
          <p>{LABELS.aboutTemplate}</p>
          <Template today={today} look="button" />
        </div>
        <div className={css['few']}>
          <span>{LABELS.aFew}</span>
          <a className={css['button']} href={today}>
            {LABELS.addStudent}
          </a>
        </div>
      </div>
    </section>
  );
}

/** Under the bar, in a class with students. */
export function ImportAgain({ list, today }: { readonly list: ClassList; readonly today: string }) {
  const choose = useRef<HTMLButtonElement>(null);
  useEffect(() => choose.current?.focus(), []);
  if (list.read) return <Card read={list.read} list={list} today={today} />;
  return (
    <section className={css['again']} aria-label={LABELS.importRoster}>
      <DropPlace list={list} look="strip">
        <div className={css['words']}>
          <strong>{LABELS.dropAgain}</strong>
          <span className={css['hint']}>
            {LABELS.matched} <Guide today={today}>{LABELS.getMyEdList}</Guide>
          </span>
        </div>
        <Template today={today} look="link" />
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

/** What the file is, and what to do next. TEMPORARY until 2027-06-30: choosing the names' column and adding the students
    open today's page (`today`), until the review is here. */
function Card({ read, list, today }: { readonly read: Read; readonly list: ClassList; readonly today: string }) {
  const { kind, title, before, after, hint } = read.card;
  const heading = useRef<HTMLHeadingElement>(null);
  const another = useRef<HTMLButtonElement>(null);
  const isProblem = kind === 'spreadsheet' || kind === 'empty';
  useEffect(() => {
    const to: RefObject<HTMLElement | null> = isProblem ? another : heading;
    to.current?.focus();
  }, [read, isProblem]);
  return (
    <section className={css['card']} role={isProblem ? 'alert' : undefined} aria-label={title}>
      <div className={css['cardHead']}>
        <span className={css['mark']} data-kind={kind} aria-hidden="true">
          {kind === 'read' ? '✓' : '!'}
        </span>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
      </div>
      <p>
        {before}
        <strong>{read.fileName}</strong>
        {after}
      </p>
      <p className={css['hint']}>{hint}</p>
      <div className={css['answers']}>
        {!isProblem && (
          <a className={css['main']} href={today}>
            {kind === 'read' ? LABELS.openInToday : LABELS.chooseNames}
          </a>
        )}
        <button ref={another} type="button" className={css[isProblem ? 'main' : 'button']} onClick={list.choose}>
          {kind === 'read' ? LABELS.differentFile : LABELS.anotherFile}
        </button>
        <button type="button" className={css['button']} onClick={list.cancel}>
          {LABELS.cancel}
        </button>
      </div>
    </section>
  );
}
