import { Segments } from '../../../ui/Segments.tsx';
import { blockChoices, blockChosen, longestBlock, otherBlock } from '../model/blocks.ts';
import { LABELS } from '../model/labels.ts';
import parts from './Parts.module.css';

/** A block for a class being made: a lettered one, or a label typed beside them. */
export function BlockPicker(props: {
  readonly label: string;
  readonly block: string;
  readonly onChange: (block: string) => void;
}) {
  const { label, block, onChange } = props;
  return (
    <div className={parts['row']}>
      <Segments
        label={label}
        kind="toggles"
        segments={blockChoices()}
        chosen={blockChosen(block, otherBlock(block))}
        onChoose={onChange}
      />
      <input
        className={parts['input']}
        aria-label={LABELS.otherBlock}
        placeholder={LABELS.otherBlockExample}
        maxLength={longestBlock()}
        value={otherBlock(block)}
        onChange={event => onChange(event.target.value)}
      />
    </div>
  );
}
