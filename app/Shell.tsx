import type { ReactNode } from 'react';
import { useState } from 'react';
import css from './Frame.module.css';
import { HelpBeside } from './HelpBeside.tsx';
import { TopBar } from './TopBar.tsx';

/** The top bar over a page, with Help beside it. */
export function Shell(props: {
  /** The student list's button in the bar: null when the page has no list. */
  readonly isListOpen?: boolean | null;
  readonly onToggleList?: () => void;
  /** What stands before the page. */
  readonly beside?: ReactNode;
  /** The page takes no changes for now. */
  readonly isWaiting?: boolean;
  readonly children: ReactNode;
}) {
  const { isListOpen = null, onToggleList = () => {}, isWaiting = false } = props;
  const [isLeaving, setIsLeaving] = useState(false);
  const [helpButton, setHelpButton] = useState<HTMLElement | null>(null);
  return (
    <>
      <TopBar isListOpen={isListOpen} onToggleList={onToggleList} helpButton={setHelpButton} onLeaving={setIsLeaving} />
      <div className={css['body']} inert={isLeaving}>
        {props.beside}
        <main className={css['page']} inert={isWaiting} aria-busy={isWaiting}>
          {props.children}
        </main>
        <HelpBeside opener={helpButton} />
      </div>
    </>
  );
}
