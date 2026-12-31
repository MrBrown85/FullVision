import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Failed } from './Failed.tsx';
import css from './Opening.module.css';
import { OPENING_LINES } from './openingLines.ts';

interface OpeningProps {
  readonly hasFailed?: boolean;
  /** In a page's own place, not over the whole window. A quick page never shows it. */
  readonly isInPage?: boolean;
}

/** While the teacher's classes open: the logo with its bars rising, and a new line under it every couple of seconds. */
export function Opening({ hasFailed = false, isInPage = false }: OpeningProps) {
  if (!hasFailed)
    return (
      <div
        className={isInPage ? `app-loading app-loading--inline ${css['inPage']}` : 'app-loading'}
        role="status"
        aria-label="Opening your gradebook"
      >
        <Logo />
        <div className="app-loading-title" aria-hidden="true">
          FullVision
        </div>
        <Line />
      </div>
    );
  return (
    <main className={css['failed']}>
      <Failed title="FullVision Didn’t Open">
        Check your internet connection, then try again. Nothing you saved is lost.
      </Failed>
    </main>
  );
}

const startOf = (bar: Element | null | undefined) => bar?.getAnimations()[0]?.startTime;

/** Looks as shared/loading-screen.css says. index.html draws the same one before any code has come; this one takes its bars
    up where that one's are, so they don't jump. */
function Logo() {
  const logo = useRef<SVGSVGElement>(null);
  const [began] = useState(() => startOf(document.querySelector('.app-loading-bar')));
  useLayoutEffect(() => {
    if (began === null || began === undefined) return;
    for (const bar of logo.current?.querySelectorAll('.app-loading-bar') ?? [])
      for (const rising of bar.getAnimations()) rising.startTime = began;
  }, [began]);
  return (
    <div className="app-loading-mark" aria-hidden="true">
      <svg ref={logo} className="app-loading-logo" viewBox="0 0 64 64">
        <rect width="64" height="64" rx="15" fill="var(--auth-band-bottom)" />
        <rect className="app-loading-bar" x="13" y="38" width="8" height="10" rx="2" fill="white" opacity="0.55" />
        <rect className="app-loading-bar" x="23" y="31" width="8" height="17" rx="2" fill="white" opacity="0.7" />
        <rect className="app-loading-bar" x="33" y="24" width="8" height="24" rx="2" fill="white" opacity="0.85" />
        <rect className="app-loading-bar" x="43" y="17" width="8" height="31" rx="2" fill="white" />
      </svg>
      <div className="app-loading-shadow" />
    </div>
  );
}

const EACH = 2200;
/** As long as shared/loading-screen.css fades a line. */
const FADE = 200;

function Line() {
  const [at, setAt] = useState(() => Math.floor(Math.random() * OPENING_LINES.length));
  const [isSwapping, setSwapping] = useState(false);
  useEffect(() => {
    let fading: ReturnType<typeof setTimeout> | undefined;
    const turning = setInterval(() => {
      setSwapping(true);
      fading = setTimeout(() => {
        setAt(last => (last + 1) % OPENING_LINES.length);
        setSwapping(false);
      }, FADE);
    }, EACH);
    return () => {
      clearInterval(turning);
      clearTimeout(fading);
    };
  }, []);
  return (
    <div className={isSwapping ? 'app-loading-text is-swapping' : 'app-loading-text'} aria-hidden="true">
      {OPENING_LINES[at]}
    </div>
  );
}
