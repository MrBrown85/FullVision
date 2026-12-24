import type { Meta, StoryObj } from '@storybook/react-vite';
import { Choose, OnOff, Part, Picture, PrintBox, Toggle } from './PrintBox.tsx';

const noop = () => {};

const settings = (
  <Part name="Page">
    <Choose
      name="Which Students"
      of={[
        { id: 'all', name: 'All Students · 24' },
        { id: 'pick', name: 'Pick Students' },
      ]}
      chosen="all"
      onChoose={noop}
    />
    <Toggle
      name="Per Page"
      of={[
        { id: 'one', name: '1' },
        { id: 'two', name: '2' },
      ]}
      chosen="one"
      onChoose={noop}
    />
    <OnOff name="Feedback Comment" isOn onChange={noop} />
  </Part>
);

const meta = {
  component: PrintBox,
  args: {
    title: 'Print Rubrics',
    about: 'Lab Rubric · 3 Criteria',
    picture: <Picture page={null} at={0} count={3} words="Page 1 of 3" onTurn={noop} />,
    settings,
    foot: '24 rubrics',
    printWords: 'Print 24 Pages',
    cancelWords: 'Cancel',
    isOff: false,
    paper: null,
    onPrint: noop,
    onClose: noop,
  },
} satisfies Meta<typeof PrintBox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const NothingToPrint: Story = { args: { isOff: true, foot: 'No students selected.', printWords: 'Print' } };
