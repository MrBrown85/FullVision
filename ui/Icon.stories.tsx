import type { Meta, StoryObj } from '@storybook/react-vite';
import { Icon } from './Icon.tsx';

const NAMES = [
  'sidebar', 'help', 'person', 'letter', 'chevron', 'chevronSmall', 'sort', 'eye', 'search', 'filter', 'onlyOne',
  'student', 'arrowDown', 'again', 'book', 'copy', 'opensList', 'close', 'next', 'tray', 'camera', 'revise', 'edit', 'clear', 'send', 'observe',
  'undo', 'missing', 'excused', 'results', 'late', 'lock', 'link', 'pin', 'warning', 'rubric',
] as const; // prettier-ignore

const meta = { component: Icon, args: { name: 'person' } } satisfies Meta<typeof Icon>;
export default meta;
type Story = StoryObj<typeof meta>;

export const All: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 110px)', gap: 16 }}>
      {NAMES.map(name => (
        <div key={name}>
          <Icon name={name} />
          <div>{name}</div>
        </div>
      ))}
    </div>
  ),
};
