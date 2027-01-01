import type { Meta, StoryObj } from '@storybook/react-vite';
import { LevelDot } from './LevelDot.tsx';

const meta = { component: LevelDot, args: { level: 3 } } satisfies Meta<typeof LevelDot>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Proficient: Story = {};
export const Emerging: Story = { args: { level: 1 } };
