import type { Meta, StoryObj } from '@storybook/react-vite';
import { Segments } from './Segments.tsx';

const meta = {
  component: Segments,
  args: {
    label: 'View Mode',
    kind: 'tabs',
    chosen: 'scores',
    onChoose: () => {},
    segments: [
      { id: 'scores', name: 'Scores' },
      { id: 'competencies', name: 'Competencies' },
    ],
  },
} satisfies Meta<typeof Segments>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Tabs: Story = {};
export const TogglesWithCounts: Story = {
  args: {
    label: 'Show',
    kind: 'toggles',
    chosen: 'toGrade',
    segments: [
      { id: 'all', name: 'All' },
      { id: 'toGrade', name: 'To Grade', badge: { count: 4, look: 'blue', digits: 2 } },
      { id: 'toReturn', name: 'To Return', badge: { count: 12, look: 'amber' } },
    ],
  },
};
export const Off: Story = { args: { kind: 'toggles', isOff: true } };
