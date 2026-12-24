import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { keepOnDevice, readDevice } from '../../../data-api/devicePrefs.ts';
import { LABELS, WORDS } from '../model/labels.ts';
import css from './LegalPaper.module.css';

/** Where this browser's print box keeps its paper, in the box's own words. Safari uses the Mac's box. */
const isSafari = () => /Safari\//.test(navigator.userAgent) && !/Chrome|CriOS|Edg\//.test(navigator.userAgent);
const browserName = (): string => {
  const agent = navigator.userAgent;
  if (/Edg\//.test(agent)) return 'Edge’s';
  if (/Firefox\//.test(agent)) return 'Firefox’s';
  if (/Chrome\/|CriOS\//.test(agent)) return 'Chrome’s';
  return isSafari() ? 'Safari’s' : 'your browser’s';
};

/** A page can ask for its paper, not choose it: a print box that opens on Letter shrinks a Legal page to fit. */
export function LegalSteps({ lead }: { readonly lead: string }) {
  const rows = isSafari()
    ? [{ name: 'Paper Size', value: 'US Legal ▾' }]
    : [
        { name: 'More settings', value: '⌄' },
        { name: 'Paper size', value: 'Legal ▾' },
      ];
  const path = isSafari() ? 'Paper Size › US Legal' : 'More settings › Paper size › Legal';
  return (
    <div className={css['steps']}>
      <p>{lead}</p>
      <div className={css['picture']} aria-hidden>
        <p>
          <span>{isSafari() ? 'Printer' : 'Destination'}</span>
          <span>Your printer</span>
        </p>
        {rows.map(({ name, value }, i) => (
          <p key={name} data-change>
            <b>{i + 1}</b>
            <span>{name}</span>
            <span>{value}</span>
          </p>
        ))}
      </div>
      <p className={css['small']}>
        In {browserName()} print box: {path}.
        {isSafari() && ' No Paper Size there? Click Show Details at the foot of the print box first.'}
      </p>
    </div>
  );
}

function CameOutSmall({ onLetter, onClose }: { readonly onLetter: () => void; readonly onClose: () => void }) {
  const [isShown, setIsShown] = useState(false);
  const quiet = () => {
    keepOnDevice('fv-legal-print-quiet', '1');
    onClose();
  };
  return (
    <>
      <p>
        <span>
          <b>Did the pages come out small?</b> {WORDS.cameOutSmall}
        </span>
        <button type="button" aria-expanded={isShown} onClick={() => setIsShown(!isShown)}>
          {LABELS.showMeHow}
        </button>
        <button type="button" onClick={onLetter}>
          {LABELS.useLetter}
        </button>
        <button type="button" onClick={quiet}>
          {LABELS.dontAskAgain}
        </button>
      </p>
      {isShown && <LegalSteps lead={WORDS.nextTimeLegal} />}
    </>
  );
}

/** At the foot of the screen after a print: what was kept, and on Legal whether the pages came out small. */
export function AfterPrint(props: {
  /** Over the message with an Undo, when there is one. */
  readonly isRaised: boolean;
  readonly isLegal: boolean;
  /** Takes the copy away again. Null once it is, and for a copy printed again. */
  readonly onDidNotPrint: (() => void) | null;
  readonly onLetter: () => void;
  readonly onClose: () => void;
}) {
  const { isLegal, onDidNotPrint, onLetter, onClose } = props;
  const bar = useRef<HTMLDivElement>(null);
  // It takes the keyboard, once the print box has given it back to the page.
  useEffect(() => {
    const timer = setTimeout(() => bar.current?.querySelector('button')?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(timer);
  }, []);
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && bar.current?.contains(document.activeElement)) onClose();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => escape(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const asks = isLegal && readDevice('fv-legal-print-quiet') !== '1';
  if (!asks && !onDidNotPrint) return null;
  return (
    <div
      ref={bar}
      className={css['after']}
      role="region"
      aria-label={LABELS.savedAsPrinted}
      data-raised={props.isRaised || undefined}
    >
      {onDidNotPrint && (
        <p>
          <b>{LABELS.savedAsPrinted}</b>
          <button type="button" onClick={onDidNotPrint}>
            {LABELS.didNotPrint}
          </button>
        </p>
      )}
      {asks && <CameOutSmall onLetter={onLetter} onClose={onClose} />}
      <button type="button" className={css['close']} aria-label={LABELS.close} onClick={onClose}>
        ×
      </button>
    </div>
  );
}
