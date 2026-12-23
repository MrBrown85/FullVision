import type { Meta, StoryObj } from '@storybook/react-vite';
import { Nothing } from './Nothing.tsx';

const meta = {
  component: Nothing,
  args: { title: 'No Observations Yet', hint: 'Select a student and capture what you notice.', onTryAgain: null },
} satisfies Meta<typeof Nothing>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoneYet: Story = {};
export const DidNotLoad: Story = {
  args: { title: 'Observations Didn’t Load', hint: 'Check your internet connection.', onTryAgain: () => {} },
};
