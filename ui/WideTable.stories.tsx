import type { Meta, StoryObj } from '@storybook/react-vite';
import { useSideways, WideRow, WideTable } from './WideTable.tsx';

const COLUMNS = [
  { head: 'Last Name', width: 150, sorts: 'last' },
  { head: 'First Name', width: 140, sorts: 'first' },
  { head: 'Student Number', width: 400 },
];

function Table({
  names,
  width,
  isReadOnly = false,
}: Record<'names', string[]> & { width: number; isReadOnly?: boolean }) {
  return (
    <div style={{ width }}>
      <WideTable columns={COLUMNS} order="last" onSort={() => {}} sideways={useSideways()} isReadOnly={isReadOnly}>
        {names.map(name => (
          <WideRow key={name}>
            {COLUMNS.map(({ head }) => (
              <span key={head}>
                <input aria-label={`${head}, ${name}`} defaultValue={name} />
              </span>
            ))}
          </WideRow>
        ))}
      </WideTable>
    </div>
  );
}

const meta = { component: Table, args: { names: ['Rowan', 'Maya', 'Sol'], width: 900 } } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Fits: Story = {};
export const ScrollsSideways: Story = { args: { width: 520 } };
export const ReadOnly: Story = { args: { isReadOnly: true } };
export const NoRows: Story = { args: { names: [] } };
