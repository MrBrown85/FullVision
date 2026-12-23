import { useState } from 'react';
import { Settings } from '../features/settings/web/Settings.tsx';
import css from './Frame.module.css';
import { HelpBeside } from './HelpBeside.tsx';
import { todayAt } from './pages.ts';
import { TopBar } from './TopBar.tsx';
import { useTitle } from './useTitle.ts';

/** Settings under the top bar. It is about the teacher, not a class, so there is no student list. */
export function SettingsPage() {
  const [isLeaving, setIsLeaving] = useState(false);
  useTitle('FullVision — Settings');
  const [helpButton, setHelpButton] = useState<HTMLElement | null>(null);
  return (
    <>
      <TopBar isListOpen={null} onToggleList={() => {}} helpButton={setHelpButton} onLeaving={setIsLeaving} />
      <div className={css['body']} inert={isLeaving}>
        <main className={css['page']}>
          <Settings privacyPage={todayAt('/privacy.html')} />
        </main>
        <HelpBeside opener={helpButton} />
      </div>
    </>
  );
}
