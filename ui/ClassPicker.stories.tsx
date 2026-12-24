import type { Meta, StoryObj } from '@storybook/react-vite';
import { ClassPicker } from './ClassPicker.tsx';

const classes = [
  { id: 'sci', name: 'A · Science 8' },
  { id: 'ela', name: 'English Language Arts 10: Literary Studies and New Media, Block D' },
];

const meta = {
  component: ClassPicker,
  args: { classes: classes.slice(0, 1), chosen: 'sci', open: () => Promise.resolve() },
  decorators: [Part => <div style={{ display: 'flex', width: 320 }}>{Part()}</div>],
} satisfies Meta<typeof ClassPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ShortName: Story = {};
export const LongName: Story = { args: { classes, chosen: 'ela' } };
