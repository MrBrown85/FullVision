import css from './Breadcrumb.module.css';

/** "Dashboard › Cece Adeyemi": the way back, and where this is. */
export function Breadcrumb({ dashboard, here }: { readonly dashboard: string; readonly here: string }) {
  return (
    <nav className={css['path']} aria-label="Breadcrumb">
      <a href={dashboard}>Dashboard</a>
      <span aria-hidden="true">›</span>
      <span className={css['here']} aria-current="page">
        {here}
      </span>
    </nav>
  );
}
