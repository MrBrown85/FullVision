import type { Meta, StoryObj } from '@storybook/react-vite';
import { useSideways, WideRow, WideTable } from './WideTable.tsx';

const COLUMNS = [
  { head: 'Last Name', width: 150, sorts: 'last' },
  { head: 'First Name', width: 140, sorts: 'first' },
  { head: 'Student Number', width: 240 },
  { head: 'Pronouns', width: 240 },
];
const ROWS = [
  ['Fairweather', 'Rowan', 'STU-101', 'they/them'],
  ['Okonkwo', 'Maya', 'STU-204', 'she/her'],
  ['Zimmer', 'Sol', 'STU-310', 'he/him'],
];

function Table(props: { readonly width: number; readonly isReadOnly?: boolean; readonly isEmpty?: boolean }) {
  return (
    <div style={{ width: props.width }}>
      <WideTable
        columns={COLUMNS}
        order="last"
        onSort={() => {}}
        sideways={useSideways()}
        isReadOnly={props.isReadOnly ?? false}
      >
        {!props.isEmpty &&
          ROWS.map(row => (
            <WideRow key={row[0]}>
              {row.map((words, i) => (
                <span key={words}>
                  <input aria-label={`${COLUMNS[i]?.head}, ${row[1]}`} defaultValue={words} />
                </span>
              ))}
            </WideRow>
          ))}
      </WideTable>
    </div>
  );
}

const meta = { component: Table } satisfies Meta<typeof Table>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Fits: Story = { args: { width: 900 } };
export const ScrollsSideways: Story = { args: { width: 520 } };
export const ReadOnly: Story = { args: { width: 900, isReadOnly: true } };
export const NoRows: Story = { args: { width: 900, isEmpty: true } };
