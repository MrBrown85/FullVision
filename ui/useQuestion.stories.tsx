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
