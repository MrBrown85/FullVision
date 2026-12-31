import { useEffect, useEffectEvent } from 'react';
import { startDemo } from '../data-api/signIn.ts';
import { useQuestion } from '../ui/useQuestion.tsx';
import { demoQuestion } from './demoQuestion.ts';

/** A link straight into Demo Mode, on a device with changes the account hasn't had: it asks first. No goes to the teacher's
    own classes, with the changes still waiting to be sent. */
export function DemoAddress() {
  const { box, ask } = useQuestion();
  const open = useEffectEvent(async () => {
    if (await ask(await demoQuestion())) startDemo(false);
    location.replace('/dashboard');
  });
  useEffect(() => {
    open().catch(reportError);
  }, []);
  return box;
}
