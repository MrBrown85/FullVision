import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './Card.tsx';

const meta = { component: Card, args: { title: 'Class Details', children: <p>Room 204</p> } } satisfies Meta<
  typeof Card
>;
export default meta;

export const WithATitle: StoryObj<typeof meta> = {};
