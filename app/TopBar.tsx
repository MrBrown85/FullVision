import { Link, useLocation } from '@tanstack/react-router';
import type { Ref } from 'react';
import { isDemo } from '../data-api/open.ts';
import { isOffline, isSignedOut, readSaving, trySavingAgain } from '../data-api/saving.ts';
import { isTrial } from '../data-api/trial.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Icon } from '../ui/Icon.tsx';
import { LABELS } from '../ui/labels.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { DemoMenu } from './DemoMenu.tsx';
import { CLASS_SETTINGS_PAGE, PAGES, STUDENT_PAGE, todayAt } from './pages.ts';
import css from './TopBar.module.css';
import { useHelp } from './useHelp.tsx';
import { useLeaving } from './useLeaving.ts';

export function TopBar(props: {
  /** Null on a page without the student list. */
  readonly isListOpen: boolean | null;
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
          onClick={props.onToggleList}
        >
          <Icon name="sidebar" />
        </button>
      )}
      {isDemo() && <DemoMenu onLeave={leaving.leaveDemo} onReset={leaving.resetDemo} />}
      {isTrial() && <NewVersion />}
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
  // A student and Class Settings belong to the Dashboard, so its tab stays lit.
  const isUnder = useLocation({ select: ({ pathname }) => [STUDENT_PAGE, CLASS_SETTINGS_PAGE].includes(pathname) });
  const lit = isUnder ? '/dashboard' : null;
  return (
    <div className={css['tabs']}>
      {PAGES.map(({ path, name }) => (
        <Link key={path} to={path} className={css['tab']} aria-current={path === lit ? 'page' : undefined}>
          {name}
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
function NewVersion() {
  return (
    <p className={css['version']}>
      <span className={css['wide']}>New Version · </span>
      <a href={todayAt('/dashboard')}>Go to Today’s</a>
    </p>
  );
}

/** Where the saves are. A click tries again when there is a problem, or goes to sign in when that is the
    problem. Nothing else ever says a save failed. */
function SyncDot({ onSignIn }: { readonly onSignIn: () => void }) {
  const { state, words } = useDoor(readSaving);
  return (
    <div className={css['sync']} role="status">
      <button
        type="button"
        className={css['syncButton']}
        title={words}
        aria-label={words}
        disabled={state !== 'problem'}
        onClick={() => (isSignedOut() ? onSignIn() : trySavingAgain())}
      >
        <span className={css['syncDot']} data-state={state} />
      </button>
    </div>
  );
}
