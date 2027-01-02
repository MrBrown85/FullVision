import { useState } from 'react';
import { Settings } from '../features/settings/web/Settings.tsx';
import { todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useDeleteAccount } from './useDeleteAccount.ts';
import { useTitle } from './useTitle.ts';

/** Settings under the top bar. It is about the teacher, not a class, so there is no student list. */
export function SettingsPage() {
  useTitle('FullVision — Settings');
  const [isLeaving, setIsLeaving] = useState(false);
  const { box, remove } = useDeleteAccount(setIsLeaving);
  return (
    <Shell isWaiting={isLeaving}>
      <Settings privacyPage={todayAt('/privacy.html')} onDelete={remove} />
      {box}
    </Shell>
  );
}
