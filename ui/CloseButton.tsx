import css from './CloseButton.module.css';

/** × at the top right of a panel or a box, which Escape closes too. */
export const CloseButton = (props: { readonly label: string; readonly onClose: () => void }) => (
  <button
    type="button"
    className={css['close']}
    aria-label={props.label}
    aria-keyshortcuts="Escape"
    onClick={props.onClose}
  >
    ×
  </button>
);
