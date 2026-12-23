import type { Meta, StoryObj } from '@storybook/react-vite';
import { LevelBar } from './LevelBar.tsx';

const spread = (...counts: number[]) =>
  ['Emerging', 'Developing', 'Proficient', 'Extending'].map((name, i) => ({
    level: i + 1,
    name,
    count: counts[i] ?? 0,
  }));

const meta = {
  component: LevelBar,
  args: { levels: spread(3, 7, 14, 4) },
  decorators: [Part => <div style={{ width: 360 }}>{Part()}</div>],
} satisfies Meta<typeof LevelBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const EveryLevel: Story = {};
export const LevelsMissing: Story = { args: { levels: spread(0, 5, 20, 0) } };
