import { Settings } from '../features/settings/web/Settings.tsx';
import { todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** Settings under the top bar. It is about the teacher, not a class, so there is no student list. */
export function SettingsPage() {
  useTitle('FullVision — Settings');
  return (
    <Shell>
      <Settings privacyPage={todayAt('/privacy.html')} />
    </Shell>
  );
}
