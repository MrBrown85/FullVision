import { edgeSaid } from '../../model/divider.ts';
import { LABELS } from '../../model/labels.ts';
import type { WorkView } from '../../../../data-api/workView.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import css from './EdgeHandle.module.css';
import type { Edge } from './useEdge.ts';

/** The handle on the rubric's edge: dragged, it sets its width, and a press goes from the large to the small. */
export function EdgeHandle({ edge, view }: { readonly edge: Edge; readonly view: WorkView }) {
  const { now, least, most, words } = edgeSaid(view, edge.at);
  return (
    <div
      role="separator"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a separator with a value is a control
      tabIndex={0}
      data-keys="edge"
      className={css['handle']}
      aria-orientation="vertical"
      aria-label={LABELS.rubricWidth}
      aria-valuenow={now}
      aria-valuemin={least}
      aria-valuemax={most}
      aria-valuetext={words}
      title={LABELS.rubricWidth}
      data-small={view.isSmall || undefined}
      {...edge.handle}
    >
      <Icon name="next" />
    </div>
  );
}
