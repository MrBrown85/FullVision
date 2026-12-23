import { useEffect, useId, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { isDemo } from '../../../data-api/open.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { browserWords } from '../model/browser.ts';
import { LABELS } from '../model/labels.ts';
import { attachedWords, canSend, LONGEST, report, wholeReport } from '../model/report.ts';
import css from './Report.module.css';

/** The code in the name of the script this page runs, which each release changes. A developer's copy has none. */
const version = (): string =>
  /index-(.+)\.js/.exec(document.querySelector('script[data-fv-entry]')?.getAttribute('src') ?? '')?.[1] ?? '';

/** Report a Problem, over the page it is about. */
export function Report({ page, onClose }: { readonly page: string; readonly onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [outcome, setOutcome] = useState('');
  useEffect(() => {
    keepUnsaved('report', typed !== '');
    return () => keepUnsaved('report', false);
  }, [typed]);
  const finish = (words: string) => {
    setOutcome(words);
    setTyped('');
  };
  return (
    // A click beside it never loses what was typed.
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable={!canSend(typed)} onOpenChange={onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              {LABELS.title}
            </Heading>
            <CloseButton label="Close" onClose={onClose} />
          </header>
          {/* Always here, so a screen reader hears it fill. */}
          <p role="status" className={css['outcome']}>
            {outcome}
          </p>
          {outcome ? (
            <footer className={css['foot']}>
              {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- Send had the keyboard, and is gone */}
              <button type="button" className={css['main']} autoFocus onClick={onClose}>
                {LABELS.done}
              </button>
            </footer>
          ) : (
            <Writing page={page} typed={typed} onType={setTyped} onSent={finish} onCancel={onClose} />
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** What happened, in the teacher's words, what goes with it, and the ways out. */
function Writing(props: {
  readonly page: string;
  readonly typed: string;
  readonly onType: (typed: string) => void;
  readonly onSent: (outcome: string) => void;
  readonly onCancel: () => void;
}) {
  const { page, typed } = props;
  const id = useId();
  const [isSending, setIsSending] = useState(false);
  const attached = { page, version: version(), browser: browserWords(navigator.userAgent) };
  const send = async () => {
    setIsSending(true);
    props.onSent(await report(typed, attached));
  };
  return (
    <>
      <label className={css['label']} htmlFor={id}>
        {LABELS.describe}
      </label>
      <textarea
        id={id}
        className={css['typed']}
        rows={6}
        maxLength={LONGEST}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- a box opens with the keyboard in it
        autoFocus
        readOnly={isSending}
        aria-describedby={`${id}-hint`}
        value={typed}
        onChange={event => props.onType(event.target.value)}
      />
      <p id={`${id}-hint`} className={css['small']}>
        {LABELS.noNames}
      </p>
      <p className={css['small']}>{attachedWords(attached)}</p>
      <footer className={css['foot']}>
        {isDemo() && <p className={css['small']}>{LABELS.demo}</p>}
        <button type="button" className={css['cancel']} onClick={props.onCancel}>
          {SHARED.cancel}
        </button>
        {isDemo() ? (
          <Copy text={wholeReport(typed, attached)} />
        ) : (
          <Send isReady={canSend(typed)} isSending={isSending} onSend={send} />
        )}
      </footer>
    </>
  );
}

function Send(props: { readonly isReady: boolean; readonly isSending: boolean; readonly onSend: () => Promise<void> }) {
  const { isReady, isSending, onSend } = props;
  return (
    // Not `disabled` as it sends, which would drop the keyboard's place.
    <button
      type="button"
      className={css['main']}
      disabled={!isReady}
      aria-disabled={isSending}
      onClick={() => {
        if (!isSending) onSend().catch(reportError);
      }}
    >
      {isSending ? LABELS.sending : LABELS.send}
    </button>
  );
}

function Copy({ text }: { readonly text: string }) {
  const [copied, setCopied] = useState('');
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(text);
  };
  return (
    <button type="button" className={css['main']} onClick={() => void copy().catch(reportError)}>
      {copied === text ? LABELS.copied : LABELS.copy}
    </button>
  );
}
