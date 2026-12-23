import type { Meta, StoryObj } from '@storybook/react-vite';
import { LevelBadge } from './LevelBadge.tsx';

const LEVELS = [
  { level: 0, text: 'IE', title: 'Insufficient Evidence' },
  { level: 1, text: 'EMG', title: 'Emerging' },
  { level: 2, text: 'DEV', title: 'Developing' },
  { level: 3, text: 'PRF', title: 'Proficient' },
  { level: 4, text: 'EXT', title: 'Extending' },
];

const meta = {
  component: LevelBadge,
  args: { text: 'PRF', level: 3, title: 'Proficient' },
} satisfies Meta<typeof LevelBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EveryLevel: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8 }}>
      {LEVELS.map(badge => (
        <LevelBadge key={badge.level} {...badge} />
      ))}
    </div>
  ),
};
export const LetterAndPercent: Story = { args: { text: 'B 78%' } };
