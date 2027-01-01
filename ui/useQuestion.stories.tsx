import type { Meta, StoryObj } from '@storybook/react-vite';
import { useQuestion, type Ask } from './useQuestion.tsx';

/** The box is only ever asked for, so each story presses a button that asks. */
function Asking({ question }: { readonly question: Parameters<Ask>[0] }) {
  const { box, ask } = useQuestion();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          ask(question).catch(reportError);
        }}
      >
        Ask
      </button>
      {box}
    </>
  );
}

const meta = {
  component: Asking,
  play: ({ canvasElement }) => canvasElement.querySelector('button')?.click(),
} satisfies Meta<typeof Asking>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {
  args: {
    question: { title: 'Return Grades', message: 'Return grades to 3 students?', yes: 'Return' },
  },
};
export const Danger: Story = {
  args: {
    question: {
      title: 'Reset Demo Data',
      message: 'All classes are deleted and the sample Science 8 class is restored. This cannot be undone.',
      yes: 'Reset',
      isDanger: true,
    },
  },
};
export const MustAnswer: Story = {
  args: {
    question: {
      title: 'Restore Account',
      message: 'Your account is scheduled for deletion on January 15. Restore it now?',
      yes: 'Restore',
      no: 'Continue Deletion',
      mustAnswer: true,
    },
  },
};
const line = (title: string, count: number, words: string, warning = '') => ({ title, count, words, warning });
export const Lines: Story = {
  args: {
    question: {
      title: 'Return 24 Grades Now?',
      yes: 'Return 24 Graded',
      lines: [
        line('Light Lab', 4, 'Avery, Mia, Sam and 1 other'),
        line('Cells Quiz', 2, 'Liv and Noah', 'Not returned: Priya, with an answer still to assess.'),
        line(
          'Ecosystems Field Study: Observations, Measurements and a Written Conclusion',
          12,
          'Avery, Ines, Leo and 9 others',
        ),
        line('Current Events: Week of November 30', 3, 'Ines, Leo and Sam'),
        line('Poem', 1, 'Avery'),
        line('Food Webs', 1, 'Mia'),
        line('Lab Safety', 1, 'Noah'),
      ],
    },
  },
};
export const OneLine: Story = {
  args: {
    question: { title: 'Return 1 Grade Now?', yes: 'Return 1 Graded', lines: [line('Poem', 1, 'Avery')] },
  },
};
