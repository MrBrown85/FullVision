# app.fullvision.ca: Putting the New Web App Online

The new web app gets a Netlify project of its own, built from this repository (`docs/decisions/2026-12-22-new-app-at-its-own-address.md`). The code is ready. **Nothing below is set up until Colin approves it.**

## How It Is Served

- `app/netlify.toml` is the project's only settings file. The headers, the page policy and the address rules are in `scripts/new-app-site.mjs`; the build writes them into `dist-app/`, and the browser tests run under them.
- `scripts/build-new-app.sh` is what Netlify runs. After the build it adds what writes a transcript out, as today's site has: the model, its library and its runtime, about 95 MB of each deploy. Each device fetches them only when its teacher first makes a transcript.
- Nothing runs on Netlify's servers for a page: every address is one file. The page holds no script of its own, so the policy allows only the site's own files.
- `data-api/trial.ts` lets in only the accounts on the server's owner list (`fv_owner`). It asks at sign-in, before an account is opened for anyone new. This keeps people out of an unfinished app. It is not what guards the data: the server gives each teacher only their own classes at any address.
- **Error reports** go where today's do, by today's file and its privacy rules (`shared/sentry-init.js`): no names, marks or student work. Sentry marks them `new-app`. A page that breaks shows Try Again and leaves the top bar and the student list working.
- **With no internet** the app opens from the copy kept on the device (`app/worker.ts`, Workbox). The page itself comes from the server whenever that answers, within three seconds, so a new release shows on the first visit. A page left open moves to it when nothing would be lost, by today's own code (`shared/auto-update.ts`). Only Workbox's browser parts are used: its build tools brought three security warnings, so `scripts/new-app-worker.mjs` lists the files itself.

## The Settings

| Where                             | Setting                                                    | Value                                                     |
| --------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
| Netlify, a new project            | Repository                                                 | this one                                                  |
|                                   | Production branch                                          | `production-app`, a new branch                            |
|                                   | Base directory                                             | empty                                                     |
|                                   | Package directory                                          | `app`                                                     |
|                                   | Environment variables                                      | `SUPABASE_URL` and `SUPABASE_KEY`, as today's project has |
|                                   | Domain                                                     | `app.fullvision.ca`                                       |
| Supabase, Auth, URL Configuration | Redirect URLs, one more                                    | `https://app.fullvision.ca/**`                            |
| Supabase, Auth, URL Configuration | Site URL                                                   | unchanged                                                 |
| Google sign-in                    | nothing: Google answers to Supabase, not to either address |                                                           |

## Before the First Release

- **Credits:** Colin is on Netlify Pro, with plenty left (Dec 22). The project goes in the same team as fullvision.ca. The new app is still released only when he says, like today's.
- Netlify reads the settings file in the package directory first. Its documentation does not say whether it also reads the one at the top. So the first release is checked at the project's own netlify.app address, before the domain is added: the headers are `scripts/new-app-site.mjs`'s, and `/dashboard` and `/gradebook` open the new app.

## After It Is Online

1. Sign in with a password and with Google. Send a password reset and open its link.
2. Enter a mark at fullvision.ca, and see it arrive in the new app's student list on its own.
3. Sign in as someone else: they are sent to fullvision.ca, and no account is opened.

## Later

- `supabase/functions/teacher-cards` answers only fullvision.ca. It must know the new address before the page that prints cards is built.
- Letting colleagues in needs a list of its own. `fv_owner` also opens the counts at fullvision.ca/health.
- The top bar's "New Version · Go to Today's" went on 2026-12-25 (Colin). At the switch, `FV_TRIAL` and `data-api/trial.ts` go, and app.fullvision.ca sends people to fullvision.ca.
