import type { Meta, StoryObj } from '@storybook/react-vite';
import { SidePanel } from './SidePanel.tsx';

const noop = () => {};

const meta = {
  component: SidePanel,
  parameters: { layout: 'fullscreen' },
  args: {
    isOpen: true,
    labelledBy: 'panel-title',
    opener: null,
    onClose: noop,
    onGone: noop,
    children: (
      <h2 id="panel-title" tabIndex={-1}>
        Ecosystems Field Study
      </h2>
    ),
  },
  decorators: [
    Part => (
      <div style={{ display: 'flex', height: '100vh' }}>
        <p style={{ flex: 1, padding: 24 }}>The page beside it.</p>
        {Part()}
      </div>
    ),
  ],
} satisfies Meta<typeof SidePanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
