import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import { focusPlace } from '../ui/focusPlace.ts';
import css from './Frame.module.css';
import { HelpBeside } from './HelpBeside.tsx';
import shell from './Shell.module.css';
import { TopBar } from './TopBar.tsx';

/** The top bar over a page, with Help beside it. */
export function Shell(props: {
  /** The student list's button in the bar: null when the page has no list. */
  readonly isListOpen?: boolean | null;
  /** The page shown has no room for it now: its button is grey. */
  readonly isListOff?: boolean;
  readonly onToggleList?: () => void;
  /** What stands before the page. */
  readonly beside?: ReactNode;
  /** The page takes no changes for now. */
  readonly isWaiting?: boolean;
  readonly children: ReactNode;
}) {
  const { isListOpen = null, onToggleList = () => {}, isListOff = false, isWaiting = false } = props;
  const [isLeaving, setIsLeaving] = useState(false);
  const [helpButton, setHelpButton] = useState<HTMLElement | null>(null);
  const main = useRef<HTMLElement>(null);
  return (
    <>
      <a
        className={shell['skip']}
        href="#main"
        onClick={event => {
          // The address stays the page's own.
          event.preventDefault();
          focusPlace(main.current);
        }}
      >
        Skip to main content
      </a>
      <TopBar
        isListOpen={isListOpen}
        isListOff={isListOff}
        onToggleList={onToggleList}
        helpButton={setHelpButton}
        onLeaving={setIsLeaving}
      />
      <div className={css['body']} inert={isLeaving}>
        {props.beside}
        <main ref={main} id="main" className={css['page']} inert={isWaiting} aria-busy={isWaiting}>
          {props.children}
        </main>
        <HelpBeside opener={helpButton} />
      </div>
    </>
  );
}
