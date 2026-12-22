import { Button, Dialog, DialogTrigger, Heading, Popover } from 'react-aria-components';
import { Icon } from '../ui/Icon.tsx';
import css from './DemoMenu.module.css';
import { SIGN_IN_PAGE } from './pages.ts';

export function DemoMenu(props: { readonly onLeave: (address: string) => void; readonly onReset: () => void }) {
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
                <Button className={css['primary'] ?? ''} onPress={() => props.onLeave(`${SIGN_IN_PAGE}#signup`)}>
                  Create an Account
                </Button>
                <Button className={css['secondary'] ?? ''} onPress={() => props.onLeave(SIGN_IN_PAGE)}>
                  Sign In
                </Button>
              </div>
              <div className={css['rule']} />
              <Button
                className={css['reset'] ?? ''}
                onPress={() => {
                  close();
                  props.onReset();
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
