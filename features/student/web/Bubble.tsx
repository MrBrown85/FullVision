import css from './Bubble.module.css';

/** The student's own words, as a quotation. */
export const Bubble = ({ children }: { readonly children: string }) => (
  <blockquote className={css['bubble']}>{children}</blockquote>
);

/** Whose words these are: "From Ana", or "Set by you". */
export const Whose = ({ isYou = false, children }: { readonly isYou?: boolean; readonly children: string }) => (
  <span className={css['whose']} data-you={isYou || undefined}>
    {children}
  </span>
);
