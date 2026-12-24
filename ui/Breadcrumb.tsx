import css from './Breadcrumb.module.css';
import { LABELS } from './labels.ts';

/** "Dashboard › Cece Adeyemi": the way back, and where this is. */
export function Breadcrumb(props: {
  readonly dashboard: string;
  readonly here: string;
  /** Whose it is, when the page itself doesn't say: a step's class. */
  readonly whose?: string | undefined;
}) {
  const { dashboard, here, whose } = props;
  return (
    <nav className={css['path']} aria-label="Breadcrumb">
      <a href={dashboard}>{LABELS.dashboard}</a>
      <span aria-hidden="true">›</span>
      <span className={css['here']} aria-current="page">
        {here}
      </span>
      {whose && <span>{whose}</span>}
    </nav>
  );
}
