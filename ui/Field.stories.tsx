import type { Meta, StoryObj } from '@storybook/react-vite';
import { Field } from './Field.tsx';

const meta = {
  component: Field,
  args: { label: 'Email', type: 'email', placeholder: 'you@school.ca', fills: 'email', text: '', onType: () => {} },
} satisfies Meta<typeof Field>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = { args: { text: 'teacher@school.ca' } };
export const First: Story = { args: { text: 'teacher@school.ca', type: 'text', isFirst: true } };
export const Password: Story = {
  args: { label: 'Password', type: 'password', fills: 'current-password', placeholder: 'Password', text: 'example' },
};
export const Problem: Story = {
  args: { text: 'teacher@school', problem: 'This email can’t be used. Check how it is typed.' },
};
export const SeveralLines: Story = {
  args: {
    label: 'Late Work Policy',
    type: 'text',
    lines: 2,
    isOptional: true,
    hint: 'Optional. Printed reports show it.',
  },
};
export const Choices: Story = {
  args: { label: 'Pronouns', type: 'text', placeholder: '', choices: ['he/him', 'she/her', 'they/them'] },
};
export const Day: Story = { args: { label: 'Date of Birth', type: 'date', text: '2012-03-04' } };
export const OnlyToRead: Story = { render: () => <Field label="Grade Level" text="8" /> };
