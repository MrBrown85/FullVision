import type { Meta, StoryObj } from '@storybook/react-vite';
import { UndoMessage } from './UndoMessage.tsx';

const noop = () => {};

const meta = {
  component: UndoMessage,
  args: { words: '3 blank cells marked Missing for Mateo Cruz', onGone: noop },
} satisfies Meta<typeof UndoMessage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithUndo: Story = { args: { onUndo: noop } };
export const AnotherButton: Story = {
  args: { words: 'Your draft is here.', button: 'Copy Draft', lasts: null, onUndo: noop },
};
export const WordsOnly: Story = { args: { words: 'Taking back from Mateo' } };
