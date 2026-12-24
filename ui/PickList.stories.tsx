import type { Meta, StoryObj } from '@storybook/react-vite';
import { PickList } from './PickList.tsx';

const line = (seek: string, more = {}) => ({ id: seek, seek, look: seek, ...more });

const meta = {
  component: PickList,
  args: {
    label: 'Tags',
    at: { left: 0, top: 0 },
    width: 280,
    search: 'Search tags…',
    groups: [
      { name: 'Core competencies', lines: [line('Creative Thinking', { isChosen: true }), line('Communicating')] },
      { name: 'Custom tags', lines: [line('Lab safety')] },
    ],
    onPick: () => {},
    onClose: () => {},
  },
  decorators: [
    Story => (
      <div style={{ position: 'relative', height: 360 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PickList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const UnderHeadings: Story = {};
export const SeveralTicked: Story = { args: { hasTicks: true, isMany: true } };
export const OpeningUp: Story = { args: { at: { left: 0, bottom: 0 } } };
export const WithNothingYet: Story = { args: { search: undefined, note: 'You have no tags yet.', groups: [] } };
export const AShortMenu: Story = {
  args: {
    search: undefined,
    isMenu: true,
    width: 180,
    groups: [
      { name: null, lines: [line('Lesson', { isChosen: true }), line('Lab'), line('Edit…', { isAside: true })] },
    ],
  },
};
