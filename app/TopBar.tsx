import { Link } from '@tanstack/react-router';
import type { Ref } from 'react';
import { useState } from 'react';
import { isDemo } from '../data-api/open.ts';
import type { Saving } from '../data-api/saving.ts';
import { isOffline, isSignedOut, readSaving, trySavingAgain } from '../data-api/saving.ts';
import { isTrial } from '../data-api/trial.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Icon } from '../ui/Icon.tsx';
import { LABELS } from '../ui/labels.ts';
import { AccountMenu } from './AccountMenu.tsx';
import { DemoMenu } from './DemoMenu.tsx';
import { PAGES, todayAt } from './pages.ts';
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
      <div className={css['tabs']}>
        {PAGES.map(({ path, name }) => (
          <Link key={path} to={path} className={css['tab']}>
            {name}
          </Link>
        ))}
      </div>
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
  const saving = useDoor(readSaving);
  const { state, words } = saving;
  return (
    <div className={css['sync']}>
      <p role="status" className={css['heard']}>
        {useSpoken(saving)}
      </p>
      <button
        type="button"
        className={css['syncButton']}
        disabled={state !== 'problem'}
        onClick={() => (isSignedOut() ? onSignIn() : trySavingAgain())}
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

/** What a screen reader says of the saves by itself: a problem, and the words once it is over. Not each mark's save. */
function useSpoken({ state, words }: Saving): string {
  const [last, setLast] = useState<'quiet' | 'problem' | 'over'>('quiet');
  let now = last;
  if (state === 'problem') now = 'problem';
  else if (state === 'saved' && last === 'problem') now = 'over';
  else if (state === 'saving' && last === 'over') now = 'quiet';
  if (now !== last) setLast(now);
  return now === 'quiet' || state === 'saving' ? '' : words;
}
