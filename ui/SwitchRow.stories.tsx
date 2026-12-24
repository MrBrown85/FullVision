import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SwitchRow } from './SwitchRow.tsx';

function Kept({ hint }: { readonly hint?: string }) {
  const [isOn, setIsOn] = useState(true);
  return <SwitchRow label="With My Permission" hint={hint} isOn={isOn} onChange={setIsOn} />;
}

const meta = { component: Kept } satisfies Meta<typeof Kept>;
export default meta;

export const Plain: StoryObj<typeof meta> = {};
export const WithAHint: StoryObj<typeof meta> = {
  args: { hint: 'Students see it out of 24. You still grade it out of 6.' },
};
