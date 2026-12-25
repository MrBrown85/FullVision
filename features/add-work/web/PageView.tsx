import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import { Button, Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import css from './PageView.module.css';
import { Picture } from './Picture.tsx';

/** Pages to look at. */
export interface Viewed {
  /** "Piece 5, Mia Kaur", or the file's name. */
  readonly title: string;
  readonly pages: readonly { readonly blob: Blob; readonly label: string }[];
  readonly at: number;
}

/** A page full size, over everything. The arrows go through the pages, and Space, Escape or a click beside it closes it. */
export function PageView({ viewed, onClose }: { readonly viewed: Viewed; readonly onClose: () => void }) {
  const { title, pages } = viewed;
  const [at, setAt] = useState(viewed.at);
  const page = pages[at];
  const step = (by: number) => setAt(was => Math.max(0, Math.min(pages.length - 1, was + by)));
  const where = [page?.label, pages.length > 1 && `${at + 1} of ${pages.length}`].filter(Boolean).join(' · ');
  const onKey = (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (by) step(by);
    else if (event.key === ' ') onClose();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''} aria-label={`${title}, ${where}`}>
          <div className={css['keys']} onKeyDownCapture={onKey}>
            <header className={css['bar']}>
              <b className={css['title']}>{title}</b>
              <span role="status">{where}</span>
              {pages.length > 1 && (
                <span className={css['steps']}>
                  <Button className={css['back'] ?? ''} aria-label={LABELS.previousPage} onPress={() => step(-1)}>
                    <Icon name="opensList" />
                  </Button>
                  <Button className={css['next'] ?? ''} aria-label={LABELS.nextPage} onPress={() => step(1)}>
                    <Icon name="opensList" />
                  </Button>
                </span>
              )}
              {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- it opens with the keyboard in it */}
              <Button className={css['close'] ?? ''} autoFocus onPress={onClose}>
                {LABELS.close}
              </Button>
            </header>
            <div className={css['picture']}>
              <Picture of={page?.blob} alt={page?.label ?? ''} />
            </div>
            <p className={css['hint']}>{LABELS.viewKeys}</p>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
