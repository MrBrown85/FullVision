import type { Meta, StoryObj } from '@storybook/react-vite';
import { PrivateWords } from './PrivateWords.tsx';

const meta = {
  component: PrivateWords,
  args: { name: 'Mateo Cruz', text: '', isCovered: true, onToggle: () => {} },
} satisfies Meta<typeof PrivateWords>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Covered: Story = {};
export const Shown: Story = { args: { text: 'Left the room without a word.', isCovered: false } };
