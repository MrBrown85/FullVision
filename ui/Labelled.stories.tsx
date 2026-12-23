import type { Meta, StoryObj } from '@storybook/react-vite';
import { Labelled } from './Labelled.tsx';
import { Picker } from './Picker.tsx';

const choices = [{ id: '', name: 'Choose a Category' }];

const meta = {
  component: Labelled,
  args: {
    label: 'Category',
    children: said => <Picker {...said} label="Category" choices={choices} chosen="" onChoose={() => {}} />,
  },
} satisfies Meta<typeof Labelled>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const Hint: Story = { args: { hint: 'This class has no grading categories yet.' } };
export const Problem: Story = { args: { problem: 'Each assignment needs a category to count toward the grade.' } };
