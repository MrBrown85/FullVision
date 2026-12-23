import type { Meta, StoryObj } from '@storybook/react-vite';
import { centredAt, HoverCard } from './HoverCard.tsx';

const meta = {
  component: HoverCard,
  args: {
    look: 'card',
    on: () => document.getElementById('about'),
    place: (on, card) => centredAt(on.bottom + 6, on, card),
    onGone: () => {},
    children: <div style={{ padding: 16 }}>25 of 28 scored</div>,
  },
  render: args => (
    <>
      <button type="button" id="about" style={{ marginLeft: 120 }}>
        Class Average
      </button>
      <HoverCard {...args} />
    </>
  ),
} satisfies Meta<typeof HoverCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Card: Story = {};
export const Tip: Story = { args: { look: 'tip', children: 'Explain and infer different perspectives' } };
