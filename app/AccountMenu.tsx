import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { readTeacherName } from '../data-api/account.ts';
import { downloadAllMyData } from '../data-api/allMyData.ts';
import { readIconCount, readIconCountLimit, turnIconCount } from '../data-api/iconCount.ts';
import { isDemo } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { Action } from '../ui/ActionMenu.tsx';
import { ActionMenu } from '../ui/ActionMenu.tsx';
import { Icon } from '../ui/Icon.tsx';
import css from './TopBar.module.css';
import { SETTINGS_PAGE } from './pages.ts';
import { useHelp } from './useHelp.tsx';
import { useMedia } from './useMedia.ts';
import { useReport } from './useReport.tsx';

export function AccountMenu(props: { readonly onSignOut: () => void; readonly onResetDemo: () => void }) {
  const name = useDoor(readTeacherName);
  const navigate = useNavigate();
  const [working, setWorking] = useState('');
  const { show } = useHelp();
  const report = useReport();
  const hasHelp = useMedia('(max-width: 600px)');
  const reset: Action = { name: 'Reset Demo Data', icon: 'again', isDanger: true, onChoose: props.onResetDemo };
  const isCounting = useDoor(readIconCount);
  const iconCount: Action = {
    name: 'App Icon Count',
    icon: 'bell',
    isOn: isCounting === true,
    note: useDoor(readIconCountLimit),
    onChoose: () => void turnIconCount(!isCounting).catch(reportError),
  };
  const actions: readonly Action[] = [
    { name: 'Settings', icon: 'settings', onChoose: () => void navigate({ to: SETTINGS_PAGE }).catch(reportError) },
    ...(hasHelp ? [{ name: 'Help', icon: 'help' as const, onChoose: () => show('') }] : []),
    { name: 'Report a Problem', icon: 'flag', onChoose: report.open },
    {
      name: 'Download All My Data',
      icon: 'download',
      onChoose: () => void downloadAllMyData(setWorking).catch(reportError),
    },
    ...(isCounting === null ? [] : [iconCount]),
    ...(isDemo() ? [reset] : []),
    { name: 'Sign Out', icon: 'signOut', isDanger: true, onChoose: props.onSignOut },
  ];
  return (
    <div className={css['account']}>
      <ActionMenu label="Account menu" actions={actions}>
        <Icon name="person" />
        <span className={css['accountName']}>{name}</span>
      </ActionMenu>
      {working && (
        <p role="status" className={css['working']}>
          {working}
        </p>
      )}
      {report.box}
    </div>
  );
}
