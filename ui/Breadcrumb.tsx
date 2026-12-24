import css from './Breadcrumb.module.css';
import { LABELS } from './labels.ts';

/** "Dashboard › Cece Adeyemi": the way back, and where this is. */
export function Breadcrumb(props: {
  readonly dashboard: string;
  readonly here: string;
  /** The page this one was opened from, when Back there goes on with something. */
  readonly from?: { readonly name: string; readonly href: string; readonly onBack: () => void } | undefined;
  /** Whose it is, when the page itself doesn't say: a step's class. */
  readonly whose?: string | undefined;
}) {
  const { dashboard, here, from, whose } = props;
  return (
    <nav className={css['path']} aria-label="Breadcrumb">
      <a href={dashboard}>{LABELS.dashboard}</a>
      <span aria-hidden="true">›</span>
      {from && (
        <>
          <a
            href={from.href}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              from.onBack();
            }}
          >
            {from.name}
          </a>
          <span aria-hidden="true">›</span>
        </>
      )}
      <span className={css['here']} aria-current="page">
        {here}
      </span>
      {whose && <span>{whose}</span>}
    </nav>
  );
}
