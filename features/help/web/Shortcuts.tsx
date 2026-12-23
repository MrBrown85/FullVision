import { useEffect, useEffectEvent } from 'react';
import { keysOf, SHORTCUTS } from '../model/shortcuts.ts';
import { Over } from './Over.tsx';
import css from './Shortcuts.module.css';

const TYPED_IN = 'input, textarea, select, [contenteditable]';

/** ? on any page, except where it is typed or something is open over the page. */
export function useQuestionMark(onPress: () => void): void {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== '?' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest(TYPED_IN)) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
    event.preventDefault();
    onPress();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
}

export function Shortcuts({ onClose }: { readonly onClose: () => void }) {
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  return (
    <Over title="Keyboard Shortcuts" holds="keys" onClose={onClose}>
      <div className={css['all']}>
        {SHORTCUTS.map(({ where, shortcuts }) => (
          <section key={where}>
            <h3 className={css['where']}>{where}</h3>
            <dl>
              {shortcuts.map(({ action, ways }) => (
                <div key={action} className={css['shortcut']}>
                  <dt>{action}</dt>
                  <dd className={css['ways']}>
                    {ways.map(way => (
                      <Way key={way} keys={keysOf(way, isMac)} />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Over>
  );
}

const Way = ({ keys }: { readonly keys: readonly string[] }) => (
  <span className={css['way']}>
    {keys.map(key => (
      <kbd key={key}>{key}</kbd>
    ))}
  </span>
);
