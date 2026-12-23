import type { Meta, StoryObj } from '@storybook/react-vite';
import { Answers, Box, Foot } from './Box.tsx';

const noop = () => {};

const meta = {
  component: Box,
  args: {
    title: 'Unsaved Changes',
    onClose: noop,
    children: <Answers yes="Sign Out Anyway" no="Cancel" onAnswer={noop} />,
  },
} satisfies Meta<typeof Box>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const Danger: Story = {
  args: {
    role: 'alertdialog',
    title: 'Reset Demo Data',
    children: <Answers yes="Reset" no="Cancel" isDanger first="no" onAnswer={noop} />,
  },
};
export const Wide: Story = {
  args: {
    wide: 520,
    title: 'Report a Problem',
    head: <button type="button">Close</button>,
    children: <Foot>Send</Foot>,
  },
};
export const LongTitle: Story = { args: { title: 'Return Grades for Ecosystems Field Study and Lab Report' } };
