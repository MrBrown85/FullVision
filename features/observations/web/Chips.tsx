import css from './Chips.module.css';

export const Parting = () => <span className={css['parting']} aria-hidden="true" />;

export const RowName = ({ children }: { readonly children: string }) => (
  <span className={css['rowName']}>{children}</span>
);
