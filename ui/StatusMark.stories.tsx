import type { Meta, StoryObj } from '@storybook/react-vite';
import { Excused, Late, Missing } from './StatusMark.tsx';

const meta = { component: Missing } satisfies Meta<typeof Missing>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EveryMark: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Missing />
      <Excused />
      <Late />
    </div>
  ),
};
