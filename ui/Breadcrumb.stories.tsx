import type { Meta, StoryObj } from '@storybook/react-vite';
import { Breadcrumb } from './Breadcrumb.tsx';

const meta = { component: Breadcrumb, args: { dashboard: '#', here: 'Cece Adeyemi' } } satisfies Meta<
  typeof Breadcrumb
>;
export default meta;

export const Student: StoryObj<typeof meta> = {};
