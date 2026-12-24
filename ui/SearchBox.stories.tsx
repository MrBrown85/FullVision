import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchBox } from './SearchBox.tsx';

const meta = {
  component: SearchBox,
  args: { label: 'Search students', placeholder: 'Search…', clearLabel: 'Clear Search', text: '', onType: () => {} },
  decorators: [Part => <div style={{ width: 220 }}>{Part()}</div>],
} satisfies Meta<typeof SearchBox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = { args: { text: 'Mateo' } };
export const First: Story = { args: { isFirst: true } };
export const WithButton: Story = { args: { children: <button type="button">Go</button> } };
