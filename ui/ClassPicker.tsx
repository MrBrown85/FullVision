import css from './ClassPicker.module.css';
import { Picker } from './Picker.tsx';

/** The class menu in a page's bar: as wide as its longest name, and never wider than the bar. */
export function ClassPicker<Id extends string>(props: {
  readonly classes: readonly { readonly id: Id; readonly name: string }[];
  readonly chosen: Id;
  readonly open: (id: Id) => Promise<unknown>;
}) {
  return (
    <div className={css['class']}>
      <Picker
        label="Select course"
        choices={props.classes}
        chosen={props.chosen}
        onChoose={id => {
          props.open(id).catch(reportError);
        }}
      />
    </div>
  );
}
