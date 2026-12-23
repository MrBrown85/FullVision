import { Settings } from '../features/settings/web/Settings.tsx';
import css from './Frame.module.css';
import { todayAt } from './pages.ts';
import { TopBar } from './TopBar.tsx';
import { useTitle } from './useTitle.ts';

/** Settings under the top bar. It is about the teacher, not a class, so there is no student list. */
export function SettingsPage() {
  useTitle('FullVision — Settings');
  return (
    <>
      <TopBar isListOpen={null} onToggleList={() => {}} />
      <div className={css['body']}>
        <main className={css['page']}>
          <Settings privacyPage={todayAt('/privacy.html')} />
        </main>
      </div>
    </>
  );
}
