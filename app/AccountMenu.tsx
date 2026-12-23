import { useState } from 'react';
import { readTeacherName } from '../data-api/account.ts';
import { downloadAllMyData } from '../data-api/allMyData.ts';
import { isDemo } from '../data-api/open.ts';
import type { Action } from '../ui/ActionMenu.tsx';
import { ActionMenu } from '../ui/ActionMenu.tsx';
import { Icon } from '../ui/Icon.tsx';
import css from './TopBar.module.css';
import { todayAt } from './pages.ts';

export function AccountMenu(props: { readonly onSignOut: () => void; readonly onResetDemo: () => void }) {
  const [working, setWorking] = useState('');
  const reset: Action = { name: 'Reset Demo Data', isDanger: true, onChoose: props.onResetDemo };
  const actions: readonly Action[] = [
    { name: 'Report a Problem', onChoose: () => location.assign(todayAt('/dashboard', { report: '1' })) },
    { name: 'Download All My Data', onChoose: () => void downloadAllMyData(setWorking).catch(reportError) },
    ...(isDemo() ? [reset] : []),
    { name: 'Sign Out', isDanger: true, onChoose: props.onSignOut },
  ];
  return (
    <div className={css['account']}>
      <ActionMenu label="Account menu" actions={actions}>
        <Icon name="person" />
        <span className={css['accountName']}>{readTeacherName()}</span>
      </ActionMenu>
      {working && (
        <p role="status" className={css['working']}>
          {working}
        </p>
      )}
    </div>
  );
}
