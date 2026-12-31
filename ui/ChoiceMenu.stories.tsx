import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChoiceMenu } from './ChoiceMenu.tsx';
import { Icon } from './Icon.tsx';

const choices = [
  { id: 'firstName', name: 'First Name' },
  { id: 'lastName', name: 'Last Name' },
  { id: 'gradeLow', name: 'Grade, Lowest First' },
  { id: 'missing', name: 'Most Missing Work' },
  { id: 'flagged', name: 'Flagged First' },
];
const button = (words: string) => (
  <>
    <Icon name="sort" />
    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{words}</span>
    <Icon name="chevronSmall" />
  </>
);
const open: StoryObj['play'] = ({ canvasElement }) => canvasElement.querySelector('button')?.click();

const meta = {
  component: ChoiceMenu,
  args: {
    label: 'Sort: Last Name',
    choices,
    chosen: 'lastName',
    onChoose: () => {},
    placement: 'bottom start',
    children: button('Sort: Last Name'),
  },
} satisfies Meta<typeof ChoiceMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { play: open };
export const Icons: Story = {
  play: open,
  args: {
    label: 'View: Rubric',
    chosen: 'rubric',
    choices: [
      { id: 'rubric', name: 'Rubric', icon: <Icon name="rubric" /> },
      { id: 'results', name: 'Results', icon: <Icon name="results" /> },
    ],
  },
};
export const Large: Story = {
  args: {
    label: 'Results by Rubric',
    choices: [
      { id: 'rubric', name: 'by Rubric' },
      { id: 'competency', name: 'by Competency' },
    ],
    chosen: 'rubric',
    isLarge: true,
    children: (
      <>
        by Rubric
        <Icon name="chevron" />
      </>
    ),
  },
};
export const Boxed: Story = { args: { ...Large.args, isBoxed: true } };
export const Link: Story = { args: { label: 'Move to… essay.pdf', isLink: true, children: 'Move to…' } };
export const Counts: Story = {
  play: open,
  args: {
    label: 'Show: All, 26',
    choices: [
      { id: 'toReturn', name: 'To Return', count: 3 },
      { id: 'returned', name: 'Returned', count: 0 },
      { id: 'all', name: 'All', count: 26 },
    ],
    chosen: 'all',
    names: {
      title: 'Students to Grade',
      names: [
        { id: 'avery', name: 'Avery Lee', isHere: true },
        { id: 'mia', name: 'Mia Kaur', isHere: false },
      ],
      onChoose: () => {},
    },
    action: {
      name: 'Return 3 Graded',
      tip: '3 drafts: Avery, Mia and Sam can’t see them yet.',
      icon: <Icon name="send" />,
      onChoose: () => {},
    },
    children: button('All 26'),
  },
};
export const LongChoice: Story = {
  args: { chosen: 'gradeLow', children: button('Sort: Grade, Lowest First') },
  decorators: [Part => <div style={{ display: 'flex', width: 120 }}>{Part()}</div>],
};
