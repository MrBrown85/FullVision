import type { Meta, StoryObj } from '@storybook/react-vite';
import { LevelRow } from './LevelRow.tsx';

const LEVELS = ['Emerging', 'Developing', 'Proficient', 'Extending'].map((name, i) => ({ level: i + 1, name }));

const meta = {
  component: LevelRow,
  args: { label: 'Interpreting Data for Ava Lee', levels: LEVELS, on: 3, isSaved: true },
} satisfies Meta<typeof LevelRow>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Saved: Story = {};
export const Suggested: Story = { args: { isSaved: false } };
export const None: Story = { args: { on: 0 } };
