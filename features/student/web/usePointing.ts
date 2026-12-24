const hasNoPointer = matchMedia('(hover: none)');

/** What makes a part of the Overview the one pointed at: the pointer, or the keyboard. On a screen with no pointer to
 * rest, the first tap only points; the second does what a press does. */
export function usePointing(isPointed: boolean, onPoint: (isPointed: boolean) => void) {
  return {
    handlers: {
      onPointerEnter: ({ pointerType }: { readonly pointerType: string }) => pointerType === 'mouse' && onPoint(true),
      onPointerLeave: ({ pointerType }: { readonly pointerType: string }) => pointerType === 'mouse' && onPoint(false),
      onFocus: ({ currentTarget }: { readonly currentTarget: Element }) =>
        currentTarget.matches(':focus-visible') && !hasNoPointer.matches && onPoint(true),
      onBlur: () => onPoint(false),
    },
    press: (act: () => void) => {
      if (hasNoPointer.matches && !isPointed) onPoint(true);
      else act();
    },
  };
}
