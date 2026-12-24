import type { DragEvent } from 'react';
import type { ClassCompetency } from '../../../data-api/classMap.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { stepPlace } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import { CompetencyCard } from './CompetencyCard.tsx';
import { colourOf } from './Swatches.tsx';
import type { MapEditor } from './useMap.ts';

interface Props {
  readonly classId: ClassId;
  readonly competency: ClassCompetency;
  readonly editor: MapEditor;
  readonly isOpen: boolean;
  readonly isNew: boolean;
  readonly onOpen: () => void;
  readonly onRemove: () => void;
  readonly drag: {
    readonly isOver: boolean;
    readonly joins: boolean;
    readonly onStart: () => void;
    readonly onEnd: () => void;
    readonly onOver: (event: DragEvent) => void;
    readonly onDrop: (event: DragEvent) => void;
  };
}

/** A competency in the list: its colour, code, name and the first line of its wording. A press opens its card. */
export function CompetencyRow(props: Props) {
  const { classId, competency, editor, isOpen, drag } = props;
  const { id, name, code, words, iCan, isEdited, source, colour } = competency;
  const step = (by: -1 | 1) => {
    const change = stepPlace(editor.map, id, by);
    if (change) editor.change([change]).catch(reportError);
  };
  const restore = {
    name: LABELS.restoreWording,
    onChoose: () => editor.save([{ kind: 'edit', id, to: { words: source } }]),
  };
  return (
    <div
      className={css['card']}
      style={colourOf(colour)}
      data-over={(drag.isOver && !drag.joins) || undefined}
      data-joins={drag.joins || undefined}
      onDragOver={drag.onOver}
      onDrop={drag.onDrop}
    >
      <div className={css['head']}>
        <Grip name={name} drag={drag} onStep={step} />
        <button type="button" className={css['open']} aria-expanded={isOpen} onClick={props.onOpen}>
          <span className={css['code']}>{code}</span>
          <span className={css['words']}>
            {name} <small>{words}</small>
          </span>
          <span className={css['count']}>
            {[isEdited && LABELS.wordingEdited, iCan.length && `${iCan.length} I Can`].filter(Boolean).join(' · ')}
          </span>
        </button>
        <ActionMenu
          label={`${LABELS.moreActions} ${name}`}
          actions={[
            ...(isEdited ? [restore] : []),
            { name: LABELS.removeFromClass, isDanger: true, onChoose: props.onRemove },
          ]}
        >
          <Icon name="more" />
        </ActionMenu>
      </div>
      {isOpen && <CompetencyCard {...{ classId, competency, editor }} isNew={props.isNew} />}
    </div>
  );
}

function Grip(props: Pick<Props, 'drag'> & { readonly name: string; readonly onStep: (by: -1 | 1) => void }) {
  const { name, drag, onStep } = props;
  return (
    <button
      type="button"
      draggable
      className={css['grip']}
      aria-label={`${LABELS.moveCompetency}: ${name}`}
      onDragStart={drag.onStart}
      onDragEnd={drag.onEnd}
      onKeyDown={event => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        onStep(event.key === 'ArrowUp' ? -1 : 1);
      }}
    >
      ⠿
    </button>
  );
}
