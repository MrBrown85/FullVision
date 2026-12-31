import type { Bulletin } from '../../../data-api/bulletins.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { useCopied } from '../../../ui/useCopied.ts';
import { menuOf } from '../model/card.ts';
import { LABELS } from '../model/labels.ts';
import css from './BulletinCard.module.css';

/** What a press in a bulletin's ⋯ menu does. */
export interface CardActions {
  readonly edit: (bulletin: Bulletin) => void;
  readonly pin: (bulletin: Bulletin) => void;
  readonly remove: (bulletin: Bulletin) => void;
  readonly takeBack: (bulletin: Bulletin) => void;
}

/** ⋯ on a bulletin. Share opens the device's own share sheet or, without one, copies the words. */
export function CardMenu({ bulletin, on }: { readonly bulletin: Bulletin; readonly on: CardActions }) {
  const { canEdit, share, canPin, canDelete } = menuOf(bulletin);
  const [isCopied, copy] = useCopied(share);
  const give = () => {
    // Not every browser has it. A teacher who shuts the sheet has not failed.
    if ('share' in navigator) navigator.share({ title: LABELS.reminder, text: share }).catch(() => {});
    else copy();
  };
  if (!canDelete) return null;
  const actions = [
    canEdit && { name: LABELS.edit, icon: 'edit' as const, onChoose: () => on.edit(bulletin) },
    share && { name: LABELS.share, icon: 'share' as const, onChoose: give },
    canPin && {
      name: bulletin.isPinned ? LABELS.unpin : LABELS.pin,
      icon: 'pin' as const,
      onChoose: () => on.pin(bulletin),
    },
    { name: LABELS.delete, icon: 'trash' as const, isDanger: true, onChoose: () => on.remove(bulletin) },
  ].filter(action => !!action);
  return (
    <span className={css['menu']}>
      {isCopied && <span role="status">{LABELS.copied}</span>}
      <ActionMenu startsOnFirst label={LABELS.more} actions={actions} />
    </span>
  );
}
