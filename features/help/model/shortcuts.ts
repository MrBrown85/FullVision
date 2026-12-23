// Every shortcut in the rebuilt app. Today's app has its own list (KEYBOARD_SHORTCUTS in shared/constants.ts).

interface Shortcut {
  readonly action: string;
  /** Each way to do it: its keys, held together with +. Mod is ⌘ on a Mac and Ctrl elsewhere. */
  readonly ways: readonly string[];
}

/** By where they work. */
export const SHORTCUTS: readonly { readonly where: string; readonly shortcuts: readonly Shortcut[] }[] = [
  { where: 'Any Page', shortcuts: [{ action: 'Show Keyboard Shortcuts', ways: ['?'] }] },
  {
    where: 'Help and Class Results',
    shortcuts: [{ action: 'Close the Panel', ways: ['Esc'] }],
  },
  {
    where: 'Gradebook',
    shortcuts: [
      { action: 'Move From Score to Score', ways: ['←', '→', '↑', '↓'] },
      { action: 'Type a Score', ways: ['0–9'] },
      { action: 'Save and Go Down', ways: ['Enter'] },
      { action: 'Save and Go Right', ways: ['Tab'] },
      { action: 'Save and Go Left', ways: ['Shift+Tab'] },
      { action: 'Leave the Score as It Was', ways: ['Esc'] },
      { action: 'Open the Menu on a Score or Name', ways: ['Shift+F10'] },
      { action: 'Undo', ways: ['Mod+Z'] },
      { action: 'Redo', ways: ['Mod+Shift+Z'] },
    ],
  },
  {
    where: 'Gradebook, in Competencies',
    shortcuts: [
      { action: 'Add a Plus or a Minus', ways: ['+', '−'] },
      { action: 'Clear a Score', ways: ['Delete'] },
      { action: 'Mark Complete or Incomplete', ways: ['C', 'I'] },
    ],
  },
  {
    where: 'Add Observation',
    shortcuts: [
      { action: 'Add the Observation', ways: ['Enter'] },
      { action: 'Start a New Line', ways: ['Shift+Enter'] },
    ],
  },
];

/** The keys to press together: ['⌘', 'Shift', 'Z']. */
export const keysOf = (way: string, isMac: boolean): readonly string[] =>
  way === '+' ? ['+'] : way.replace('Mod', isMac ? '⌘' : 'Ctrl').split('+');
