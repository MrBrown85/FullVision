import { Button, FileTrigger } from 'react-aria-components';
import type { Dropped } from './drops.ts';
import { foundFrom } from './drops.ts';

const TAKES = ['image/*', '.heic', '.heif', 'application/pdf'];

/** A button that opens the system's own chooser. */
export function ChooseFiles(props: {
  readonly words: string;
  /** What a screen reader calls it, in place of its words. */
  readonly spoken?: string;
  readonly className: string | undefined;
  readonly isFolder?: boolean;
  /** One PDF of the whole pile. */
  readonly isScan?: boolean;
  /** Something is held over it. */
  readonly 'data-over'?: boolean;
  readonly onFiles: (files: readonly Dropped[]) => void;
}) {
  const { words, spoken = words, className = '', isFolder = false, isScan = false, onFiles } = props;
  return (
    <FileTrigger
      allowsMultiple={!isScan}
      acceptDirectory={isFolder}
      acceptedFileTypes={isFolder ? [] : isScan ? ['application/pdf'] : TAKES}
      onSelect={files => onFiles(foundFrom([...(files ?? [])]))}
    >
      <Button className={className} aria-label={spoken} data-choose data-over={props['data-over'] || undefined}>
        {words}
      </Button>
    </FileTrigger>
  );
}
