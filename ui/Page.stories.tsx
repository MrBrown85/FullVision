import type { Meta, StoryObj } from '@storybook/react-vite';
import { Page } from './Page.tsx';

const meta = { component: Page, args: { title: 'Assignments', children: <p>What the page lists.</p> } } satisfies Meta<
  typeof Page
>;
export default meta;

export const OneColumn: StoryObj<typeof meta> = {};
export const WithATop: StoryObj<typeof meta> = { args: { top: <p>What stays while the rest scrolls.</p> } };
