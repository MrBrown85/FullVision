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
export const Link: Story = { args: { label: 'Move to… essay.pdf', isLink: true, children: 'Move to…' } };
export const LongChoice: Story = {
  args: { chosen: 'gradeLow', children: button('Sort: Grade, Lowest First') },
  decorators: [Part => <div style={{ display: 'flex', width: 120 }}>{Part()}</div>],
};
