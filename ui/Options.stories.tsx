import type { Meta, StoryObj } from '@storybook/react-vite';
import { Dot, Options } from './Options.tsx';

const meta = {
  component: Options,
  args: {
    id: 'tags',
    label: 'Tags',
    lit: 1,
    groups: [
      {
        name: 'Custom tags',
        lines: [
          { id: 'safety', seek: 'Lab safety', look: 'Lab safety', isChosen: true },
          {
            id: 'lead',
            seek: 'Leading',
            look: (
              <>
                <Dot colour="var(--score-4)" />
                Leading
              </>
            ),
          },
        ],
      },
    ],
    onPick: () => {},
  },
} satisfies Meta<typeof Options>;
export default meta;
type Story = StoryObj<typeof meta>;

export const OneLit: Story = {};
export const Ticked: Story = { args: { hasTicks: true, isMany: true } };
export const Menu: Story = { args: { isMenu: true } };
