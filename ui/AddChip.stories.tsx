import type { Meta, StoryObj } from '@storybook/react-vite';
import { AddChip } from './AddChip.tsx';

const meta = {
  component: AddChip,
  args: { name: 'Add Tag', isOpen: false, onPress: () => {} },
} satisfies Meta<typeof AddChip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { args: { isOpen: true } };
export const Chosen: Story = { args: { chosen: 'Small Group', hasArrow: true } };
