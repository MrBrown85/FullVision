import type { Meta, StoryObj } from '@storybook/react-vite';
import { CloseButton } from './CloseButton.tsx';

const meta = {
  component: CloseButton,
  args: { label: 'Close', onClose: () => {} },
} satisfies Meta<typeof CloseButton>;
export default meta;

export const AtRest: StoryObj<typeof meta> = {};
