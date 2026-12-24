/** What Undo's keys ask for: ⌘Z or Ctrl+Z takes back, and with Shift, or Ctrl+Y, does again. ⌘Y is the browser's. */
export function undoKey(event: KeyboardEvent): 'undo' | 'redo' | null {
  const { metaKey, ctrlKey, shiftKey, altKey, key } = event;
  if (!(metaKey || ctrlKey) || altKey) return null;
  const letter = key.toLowerCase();
  if (letter === 'z') return shiftKey ? 'redo' : 'undo';
  return letter === 'y' && !metaKey && !shiftKey ? 'redo' : null;
}
