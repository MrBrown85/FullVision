import type { Meta, StoryObj } from '@storybook/react-vite';
import { Nothing } from './Nothing.tsx';

const meta = {
  component: Nothing,
  args: { title: 'No Assessments Yet', hint: 'Create your first assessment to start grading.' },
} satisfies Meta<typeof Nothing>;
export default meta;

export const NoneYet: StoryObj<typeof meta> = {};
export const CouldNotBeRead: StoryObj<typeof meta> = {
  args: {
    title: 'Assignments Didn’t Load',
    hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
    tryAgain: { name: 'Try Again', onPress: () => undefined },
  },
};
