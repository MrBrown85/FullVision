import type { Meta, StoryObj } from '@storybook/react-vite';
import { StudentPicture } from './StudentPicture.tsx';

const meta = {
  component: StudentPicture,
  args: { initials: 'MC', colour: 'var(--active-fill)' },
} satisfies Meta<typeof StudentPicture>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};
export const Small: Story = { args: { isSmall: true } };
export const Large: Story = { args: { isLarge: true } };
export const Square: Story = { args: { isSquare: true } };
