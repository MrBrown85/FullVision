import { Button, Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import { resetDemo } from '../data-api/open.ts';
import { Icon } from '../ui/Icon.tsx';
import css from './DemoMenu.module.css';
import { todayAt } from './pages.ts';

export function DemoMenu() {
  return (
    <DialogTrigger>
      <Button className={css['pill'] ?? ''} aria-label="Demo Mode">
        Demo<span className={css['wide']}>Mode</span>
        <Icon name="chevron" />
      </Button>
      <Popover className={css['panel'] ?? ''} placement="bottom start" offset={17} crossOffset={-2}>
        <Dialog className={css['dialog'] ?? ''}>
          {({ close }) => (
            <>
              <div>
                <Heading slot="title" level={2} className={css['title'] ?? ''}>
                  Demo Mode
                </Heading>
                <p className={css['text']}>A sample Science 8 class. Nothing is saved to an account.</p>
              </div>
              <div className={css['actions']}>
                <a className={css['primary']} href={todayAt('/login.html#signup')}>
                  Create an Account
                </a>
                <a className={css['secondary']} href={todayAt('/login.html')}>
                  Sign In
                </a>
              </div>
              <div className={css['rule']} />
              <Button
                className={css['reset'] ?? ''}
                onPress={() => {
                  close();
                  resetDemo().catch(reportError);
                }}
              >
                Reset Demo Data
              </Button>
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
