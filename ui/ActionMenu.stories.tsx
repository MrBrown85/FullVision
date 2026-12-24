import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActionMenu } from './ActionMenu.tsx';
import button from './Button.module.css';
import { Icon } from './Icon.tsx';

const noop = () => {};
const actions = [
  { name: 'Report a Problem', onChoose: noop },
  { name: 'Reset Demo Data', isDanger: true, onChoose: noop },
  { name: 'Sign Out', isDanger: true, onChoose: noop },
];
const account = (name: string) => (
  <>
    <Icon name="person" />
    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</span>
  </>
);

const meta = {
  component: ActionMenu,
  args: { label: 'Account menu', actions, children: account('Ms. Brown') },
} satisfies Meta<typeof ActionMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = {
  play: ({ canvasElement }) => canvasElement.querySelector('button')?.click(),
};
export const More: Story = { args: { label: 'More', children: undefined } };
export const LongName: Story = { args: { children: account('Mrs. Alexandra Featherstonehaugh-Ramirez') } };
export const SwitchOff: Story = {
  ...Open,
  args: {
    actions: [{ name: 'App Icon Count', isOn: false, note: 'Notifications are off.', onChoose: noop }, ...actions],
  },
};
export const Icons: Story = {
  ...Open,
  args: {
    actions: [
      { name: 'Print Rubrics', icon: <Icon name="print" />, onChoose: noop },
      { name: 'Level Words', icon: <Icon name="rubric" />, isOn: true, onChoose: noop },
    ],
  },
};
export const SwitchOn: Story = {
  ...Open,
  args: { actions: [{ name: 'App Icon Count', isOn: true, onChoose: noop }, ...actions] },
};
export const IconsAndGroups: Story = {
  ...Open,
  args: {
    actions: [
      { name: 'Duplicate Class', icon: 'copy', onChoose: noop },
      { name: 'Archive Class', icon: 'archive', isDanger: true, startsGroup: true, onChoose: noop },
    ],
    foot: 'Delete Class appears here once a class is archived.',
  },
};
export const Joined: Story = {
  args: {
    label: 'Return',
    actions: [
      { name: 'Return', onChoose: noop },
      { name: 'Take Back', onChoose: noop },
    ],
    isJoined: true,
    children: <Icon name="chevron" />,
  },
  decorators: [
    Part => (
      <div style={{ display: 'flex' }}>
        <button type="button" className={button['main']} data-joined>
          Return & Next
        </button>
        {Part()}
      </div>
    ),
  ],
};
