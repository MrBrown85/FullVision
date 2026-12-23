import type { Meta, StoryObj } from '@storybook/react-vite';
import { Picker } from './Picker.tsx';

const LONG = 'English Language Arts 10: Literary Studies and New Media, Block D';
const choices = [
  { id: 'sci', name: 'Science 8' },
  { id: 'ela', name: LONG },
];

const meta = {
  component: Picker,
  args: { label: 'Select course', choices, chosen: 'sci', onChoose: () => {} },
  decorators: [Part => <div style={{ width: 220 }}>{Part()}</div>],
} satisfies Meta<typeof Picker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};
export const Small: Story = { args: { isSmall: true, choices: choices.slice(0, 1) } };
export const LongName: Story = { args: { chosen: 'ela' } };
