import css from './FolderName.module.css';

/** A folder with a tick for all of it on screen: a dash while some are ticked. */
export const FolderName = (props: {
  readonly folder: { readonly name: string };
  readonly tick: 'all' | 'some' | 'none';
  readonly onToggle: () => void;
}) => (
  <label className={css['name']}>
    <input
      type="checkbox"
      ref={box => {
        if (box) box.indeterminate = props.tick === 'some';
      }}
      checked={props.tick === 'all'}
      onChange={props.onToggle}
    />
    {props.folder.name}
  </label>
);
