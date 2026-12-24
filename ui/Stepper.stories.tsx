import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Stepper } from './Stepper.tsx';

function Kept({ isWide }: { readonly isWide: boolean }) {
  const [count, setCount] = useState(3);
  return (
    <Stepper
      label="How Many in a Group?"
      less="One Fewer"
      more="One More"
      isWide={isWide}
      isLeast={count <= 2}
      text={isWide ? `Up To ${count}` : String(count)}
      onStep={by => setCount(count + by)}
    />
  );
}

const meta = { component: Kept, args: { isWide: false } } satisfies Meta<typeof Kept>;
export default meta;

export const ANumber: StoryObj<typeof meta> = {};
export const Words: StoryObj<typeof meta> = { args: { isWide: true } };
