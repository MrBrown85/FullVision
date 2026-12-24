import type { Meta, StoryObj } from '@storybook/react-vite';
import { RawHtml } from './RawHtml.tsx';

const meta = {
  component: RawHtml,
  args: { html: '<p class="name">Ava One</p><p>Proficient</p>', looks: '.name { font-weight: 700; }' },
} satisfies Meta<typeof RawHtml>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Copy: Story = {};
