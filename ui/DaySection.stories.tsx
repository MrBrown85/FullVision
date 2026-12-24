import type { Meta, StoryObj } from '@storybook/react-vite';
import { DaySection } from './DaySection.tsx';
import { Icon } from './Icon.tsx';

const meta = {
  component: DaySection,
  args: { name: 'Yesterday', children: <p>The day’s cards.</p> },
} satisfies Meta<typeof DaySection>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const Counted: Story = { args: { count: '12 observations' } };
export const WithALine: Story = { args: { hasLine: true } };
export const WithIcon: Story = { args: { name: 'Locked', icon: <Icon name="lock" /> } };
