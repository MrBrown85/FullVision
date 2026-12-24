import type { Meta, StoryObj } from '@storybook/react-vite';
import { FilterPanel, ListHeading, Tick, TickList } from './FilterPanel.tsx';

const lists = (
  <>
    <TickList name="Category">
      <Tick name="Quizzes" dot="var(--score-3)" tick="all" onTick={() => {}} />
      <Tick name="Labs" dot="var(--score-2)" tick="none" onTick={() => {}} />
      <Tick name="A Folder With Some Ticked" tick="some" onTick={() => {}} />
      <Tick name="Inside the Folder" tick="all" isInside onTick={() => {}} />
    </TickList>
    <TickList name="Date and Context" heading="Date">
      <Tick name="This Week" kind="one" tick="all" onTick={() => {}} />
      <Tick name="Custom Dates" kind="one" tick="none" onTick={() => {}} />
      <ListHeading>Context</ListHeading>
      <Tick name="Small Group" tick="none" onTick={() => {}} />
    </TickList>
  </>
);

const meta = {
  component: FilterPanel,
  args: { label: 'Filter', clearLabel: 'Clear Filters', canClear: true, onClear: () => {}, children: lists },
  decorators: [Part => <div style={{ position: 'relative', height: 300 }}>{Part()}</div>],
} satisfies Meta<typeof FilterPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SomeTicked: Story = {};
export const NothingToClear: Story = { args: { canClear: false } };
