import type { Meta, StoryObj } from '@storybook/react-vite';
import { Designations } from './Designations.tsx';

const one = { code: 'G', words: 'G — Autism Spectrum Disorder · IEP' };
const two = { code: 'Q', words: 'Q — Learning Disability · IEP · Modified' };

const meta = { component: Designations, args: { of: [one] } } satisfies Meta<typeof Designations>;
export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = {};
export const Several: Story = { args: { of: [one, two] } };
