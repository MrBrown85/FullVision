import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchFilter } from './SearchFilter.tsx';

const meta = {
  component: SearchFilter,
  args: {
    search: {
      label: 'Search students',
      placeholder: 'Search…',
      clearLabel: 'Clear Search',
      text: '',
      onType: () => {},
    },
    filterLabel: 'Filter',
    isOn: false,
    button: { current: null },
    children: <p style={{ position: 'absolute', top: 40 }}>The panel, while Filter is open.</p>,
  },
  decorators: [Part => <div style={{ display: 'flex', width: 320, height: 80 }}>{Part()}</div>],
} satisfies Meta<typeof SearchFilter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NoFilters: Story = {};
export const AFilterOn: Story = { args: { isOn: true } };
