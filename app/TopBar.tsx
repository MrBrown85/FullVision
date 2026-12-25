import { Link, useLocation } from '@tanstack/react-router';
import type { MouseEvent, Ref } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { isDemo } from '../data-api/open.ts';
import { isOffline, isSignedOut, readSaving, trySavingAgain } from '../data-api/saving.ts';
import { isTrial } from '../data-api/trial.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Icon } from '../ui/Icon.tsx';
import { LABELS } from '../ui/labels.ts';
import { useSlide } from '../ui/useSlide.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { DemoMenu } from './DemoMenu.tsx';
import { PAGES, tabOf, todayAt } from './pages.ts';
import css from './TopBar.module.css';
import { useHelp } from './useHelp.tsx';
import { useLeaving } from './useLeaving.ts';
import { useSpoken } from './useSpoken.ts';

export function TopBar(props: {
  /** Null on a page without the student list. */
  readonly isListOpen: boolean | null;
  readonly isListOff: boolean;
  readonly onToggleList: () => void;
  readonly helpButton: Ref<HTMLButtonElement>;
  readonly onLeaving: (isLeaving: boolean) => void;
}) {
  const leaving = useLeaving(props.onLeaving);
  const help = useHelp();
  return (
    <nav className={css['bar']} aria-label="Main navigation">
      <Offline />
      {props.isListOpen !== null && (
        <button
          type="button"
          className={css['sidebarButton']}
          title="Toggle Sidebar"
          aria-label="Toggle Sidebar"
          aria-expanded={props.isListOpen}
          disabled={props.isListOff}
          onClick={props.onToggleList}
        >
          <Icon name="sidebar" />
        </button>
      )}
      {isDemo() && <DemoMenu onLeave={leaving.leaveDemo} onReset={leaving.resetDemo} />}
      {isTrial() && <NewVersion onGo={leaving.goToToday} />}
      <PageTabs />
      <SyncDot onSignIn={leaving.signIn} />
      <button
        ref={props.helpButton}
        type="button"
        className={css['help']}
        aria-label="Help"
        aria-expanded={help.at !== null}
        onClick={() => help.show(help.at === null ? '' : null)}
      >
        <Icon name="help" />
        <span className={css['wide']}>Help</span>
      </button>
      <AccountMenu onSignOut={leaving.signOut} onResetDemo={leaving.resetDemo} />
      {leaving.box}
    </nav>
  );
}

function PageTabs() {
  const lit = useLocation({ select: ({ pathname }) => tabOf(pathname) });
  const row = useRef<HTMLDivElement>(null);
  const { pill, hold } = useSlide(lit ?? '', 'pages');
  // A page with a bar of its own takes this one away: its tabs slide on from here.
  const going = useEffectEvent(hold);
  useLayoutEffect(() => () => going(), []);
  // Where the tabs don't fit they scroll, and the lit one is kept in sight.
  useEffect(() => {
    if (!row.current) return undefined;
    const show = () =>
      row.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const watch = new ResizeObserver(show);
    watch.observe(row.current);
    return () => watch.disconnect();
  }, [lit]);
  return (
    <div ref={row} className={css['tabs']}>
      {PAGES.map(({ path, name }) => (
        <Link key={path} to={path} className={css['tab']} aria-current={path === lit ? 'page' : undefined}>
          {path === lit && <span ref={pill} className={css['pill']} />}
          <span className={css['tabName']}>{name}</span>
        </Link>
      ))}
    </div>
  );
}

/** A line across the top while there is no internet. It is always here, so a screen reader hears it fill. */
function Offline() {
  const isOff = useDoor(isOffline);
  return (
    <p role="status" className={css['offline']} data-shown={isOff}>
      {isOff && LABELS.offline}
    </p>
  );
}

/** Which FullVision this is, and the way back to the other. Both have the same classes and marks. */
function NewVersion({ onGo }: { readonly onGo: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <p className={css['version']}>
      <span className={css['wide']}>New Version · </span>
      <a href={todayAt('/dashboard')} onClick={onGo}>
        Go to Today’s
      </a>
    </p>
  );
}

/** Where the saves are. A click tries again when there is a problem, or goes to sign in when that is the
    problem. Nothing else ever says a save failed. */
function SyncDot({ onSignIn }: { readonly onSignIn: () => void }) {
  const saving = useDoor(readSaving);
  const { state, words } = saving;
  const { spoken, ask } = useSpoken(saving);
  const isProblem = state === 'problem';
  return (
    <div className={css['sync']}>
      <p role="status" className={css['heard']}>
        {spoken}
      </p>
      <button
        type="button"
        className={css['syncButton']}
        // Not `disabled`, which would drop the keyboard from it as it tries again.
        aria-disabled={!isProblem}
        tabIndex={isProblem ? 0 : -1}
        onClick={() => {
          if (!isProblem) return;
          ask();
          (isSignedOut() ? onSignIn : trySavingAgain)();
        }}
      >
        {/* The words are the button's name, and the title is inside it: on the button it would be read after them. */}
        <span className={css['syncRoom']} title={words}>
          <span className={css['syncDot']} data-state={state} />
          <span className={css['heard']}>{words}</span>
        </span>
      </button>
    </div>
  );
}
