import type { Meta, StoryObj } from '@storybook/react-vite';
import { PickedChip } from './PickedChip.tsx';

const noop = () => {};

const meta = {
  component: PickedChip,
  args: { kind: 'link', name: 'QP1 Demonstrate Curiosity', onRemove: noop },
} satisfies Meta<typeof PickedChip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Link: Story = {};
export const Tag: Story = { args: { kind: 'tag', name: 'Curious' } };
export const Student: Story = { args: { kind: 'student', name: 'Ava Adams' } };
export const OpensAList: Story = { args: { name: 'Assessment: Pond Life Study', onPress: noop } };
export const Fixed: Story = { render: () => <PickedChip kind="link" name="QP1 Demonstrate Curiosity" /> };
export const LongName: Story = { args: { name: 'Assessment: Ecosystems Field Study and Lab Report, Second Draft' } };
