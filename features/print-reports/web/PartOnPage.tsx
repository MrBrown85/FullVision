import type { ReactNode } from 'react';
import { LABELS } from '../model/labels.ts';
import type { PartKey } from '../model/partList.ts';
import { CommentFrame } from './CommentOnPage.tsx';
import type { OnPage } from './onPage.ts';
import { useOnPage } from './onPage.ts';
import css from './PartOnPage.module.css';
import type { FrameOfPart } from './ReportSheets.tsx';

/** Round each part in One Student: what it can be told to do, on the screen only. */
export const PartOnPage: FrameOfPart = ({ part, isFirst, children }) => {
  const onPage = useOnPage();
  if (!onPage || part.key === 'header') return children;
  const { comments, student } = onPage;
  const isComment = part.kind === 'comment';
  return (
    <Frame onPage={onPage} of={part.key} isFirst={isFirst}>
      {isComment && isFirst ? (
        <CommentFrame comments={comments} student={student}>
          {children}
        </CommentFrame>
      ) : (
        children
      )}
    </Frame>
  );
};

function Frame(props: {
  readonly onPage: OnPage;
  readonly of: PartKey;
  readonly isFirst: boolean;
  readonly children: ReactNode;
}) {
  const { onPage, of, isFirst } = props;
  const name = onPage.nameOf(of);
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Hide is its button; Delete is the short way
    <div
      className={css['frame']}
      data-frame
      role="group"
      aria-label={name}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Tab stops at each part, so Delete can hide it
      tabIndex={isFirst ? 0 : -1}
      onKeyDown={event => {
        if (event.target !== event.currentTarget || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
        event.preventDefault();
        onPage.hide(of);
      }}
    >
      {props.children}
      {isFirst && (
        <button type="button" className={css['hide']} aria-label={`Hide ${name}`} onClick={() => onPage.hide(of)}>
          {LABELS.hide}
        </button>
      )}
    </div>
  );
}
