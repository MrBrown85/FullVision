import type { Meta, StoryObj } from '@storybook/react-vite';
import { FilterChips } from './FilterChips.tsx';

const chip = (text: string) => ({ key: text, text, tip: 'Remove Filter', label: `Remove Filter: ${text}` });

const meta = {
  component: FilterChips,
  args: { chips: ['Quizzes', '2 tags', 'This Week'].map(chip), onRemove: () => {} },
  decorators: [Part => <div style={{ display: 'flex', width: 360, padding: 8 }}>{Part()}</div>],
} satisfies Meta<typeof FilterChips>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SomeOn: Story = {};
/** The last one doesn't fit, so it is left off whole. */
export const TooManyToFit: Story = {
  decorators: [Part => <div style={{ display: 'flex', width: 200, padding: 8 }}>{Part()}</div>],
};
export const NoneOn: Story = { args: { chips: [] } };
