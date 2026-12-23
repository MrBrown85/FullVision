import type { Meta, StoryObj } from '@storybook/react-vite';
import { PointMenu } from './PointMenu.tsx';

const noop = () => {};

const meta = {
  component: PointMenu,
  args: {
    label: 'Score for Mateo Cruz',
    at: { x: 24, y: 24 },
    onChoose: noop,
    onClose: noop,
    groups: [
      [
        { id: 'edit', name: 'Edit Score', icon: 'edit' },
        { id: 'clear', name: 'Clear Score', icon: 'clear', off: 'There is no score to clear.' },
      ],
      [
        { id: 'missing', name: 'Mark Missing', icon: 'missing' },
        { id: 'excused', name: 'Excuse', icon: 'excused' },
        { id: 'late', name: 'Mark Late', icon: 'late' },
      ],
      [{ id: 'observe', name: 'Add Observation', icon: 'observe' }],
    ],
  },
} satisfies Meta<typeof PointMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const CountsNotesAndLists: Story = {
  args: {
    label: 'Mateo Cruz',
    note: 'Marks only the cells on screen.',
    groups: [
      [
        { id: 'page', name: 'Open Student Page', icon: 'student', isStrong: true, href: '#' },
        { id: 'copy', name: 'Copy Missing Work List', icon: 'copy', count: 3 },
        { id: 'results', name: 'Class Results', icon: 'results', hint: 'Avg 3.0' },
      ],
      [
        { id: 'missing', name: 'Mark Missing', icon: 'missing', lines: [[{ id: 'all', name: 'All Blank Cells' }]] },
        { id: 'excuse', name: 'Excuse', icon: 'excused', count: 0 },
      ],
    ],
  },
};
