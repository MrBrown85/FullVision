/* quizCard is on by default since G8. Tests of other screens count work without the sample quizzes
   Demo Mode now makes, so they import this after './setup.js'. A test of the quiz card turns it on itself. */
const real = BuildFlags.on;
BuildFlags.on = name => name !== 'quizCard' && real(name);
