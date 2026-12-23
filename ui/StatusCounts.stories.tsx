import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusCounts } from './StatusCounts.tsx';

const meta = {
  component: StatusCounts,
  args: { missing: ['Mateo', 'Ethan'], excused: ['Ava'], late: ['Noah'] },
  decorators: [
    Story => (
      <div style={{ display: 'flex', gap: 16 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StatusCounts>;
export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {};
export const LowerCase: Story = { args: { isLowerCase: true } };
export const OnlyMissing: Story = { args: { excused: [], late: [] } };
