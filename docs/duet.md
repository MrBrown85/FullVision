# Claude Duet and FullVision

What Claude Duet does for FullVision, what it never does, and the standing instruction to give it. Written Dec 13, 2026.

Duet is Anthropic's background assistant. It runs on its own machine in Anthropic's cloud and works through connected apps (GitHub, Gmail, a calendar). It does not work on this repository's code: it has no checkout, cannot run the tests and does not follow `CLAUDE.md`'s guards. Building, testing, pull requests, CI fixes and releases stay with Claude Code. Duet watches, reminds, sorts and drafts.

## Its duties

1. **A morning brief, school days, before 7:30 am Pacific.** From GitHub (`MrBrown85/FullVision`), ending with what waits on Colin, newest first, and nothing else:
   - pull requests merged since the last brief, and whether `main`'s latest CI run is green;
   - how many merges sit on `main` that `production` does not have, and the date of the newest merged pull request into `production` (the last release);
   - open pull requests, and any with a failing check;
   - open issues labelled `live-student-failing` (the nightly live student-page check opens them);
   - the decisions list below.
2. **Alerts.** Read mail from Sentry, Netlify, Supabase and GitHub security advisories. Tell Colin only when one needs him: a deploy failed, credits or usage near a limit, a security notice, an error that keeps repeating. Everything else it leaves alone.
3. **The decisions list.** Collect every question an agent left for Colin in a pull request description or comment ("needs Colin's call", "Colin decides", "waits on Colin"). Keep one running list with a link to each; remind him of each once, then keep it on the list until he answers or says to drop it.
4. **Recurring chores, as calendar reminders:**
   - each August: refresh the schools' reporting periods in `shared/reporting-term-presets.js`;
   - the backup restore rehearsal (`docs/database-rebuild.md` and the restore guide), until done;
   - weekly: look at usage on the health page (Colin signs in himself);
   - two weeks before each report-card period: Colin's own hands-on checks.
5. **Teacher mail about FullVision.** Sort each into bug, request or question and draft a reply for Colin to send. For a bug, draft a GitHub issue with what the teacher did, what they saw and what they expected, for Claude Code to fix. Only for mail with no student information in it (see the limits).
6. **Drafts for outside people.** Letters, proposals and briefs Colin asks for, and tracking their replies. Colin sends them.

## What it never does

- **No student data.** FullVision's student data must stay in Canada (CLAUDE.md, Stack). Duet runs in Anthropic's cloud. Never connect it to Supabase (`gradebook-prod`), never read a Sentry event, email, screenshot or file that names a student, and stop and tell Colin if one reaches it by mistake.
- **No merges, approvals, releases or deploys.** A release is Colin's word only (CLAUDE.md rule 8). The guard that enforces it runs in Claude Code on Colin's Mac, not in Duet, so Duet's GitHub access is read-only in practice: it may open an issue or comment when Colin asks, and never merges, approves, closes, labels a release, pushes or changes settings.
- **No database, no edge functions, no Netlify settings.**
- **No passwords and no signing in as Colin,** to the health page or anything else.
- **Nothing sent in Colin's name without his yes,** each time.

## How work reaches Claude Code

Duet cannot start Claude Code on Colin's Mac. It hands work over by writing it down: a GitHub issue with a clear title and the steps, or a line in the morning brief ("For Claude Code: …"). Colin or a Claude Code session picks it up from there.

## Usage

Duet draws on the same weekly usage as Claude Code, and the builders ran out of it on Dec 13, 2026. Keep it light: the brief once a school morning, mail checks a few times a day, nothing hourly.

## Setting it up

1. In Duet, check which connected apps it brought over from the Claude account. Turn Supabase off for it, or ask Anthropic's help if it cannot be turned off for Duet alone.
2. Give it the standing instruction below.
3. Run only duties 1 and 2 for two weeks. Add the rest once the brief is right.

## The standing instruction

Paste this into Duet:

```text
FullVision duties. Read docs/duet.md in the GitHub repo MrBrown85/FullVision (main branch) and follow it: the duties, the limits and the usage. In short:

Each school day before 7:30 am Pacific, brief me on FullVision from GitHub: what merged since the last brief, whether main's latest CI run is green, how many merges main has that production does not and when the last release was (newest merged pull request into production), open pull requests and any failing, open issues labelled live-student-failing, and the questions agents left for me in pull requests. End with what waits on me.

A few times a day, read mail from Sentry, Netlify, Supabase and GitHub security advisories, and tell me only when one needs me.

Never: read or handle anything that names a student (student data stays in Canada); connect to Supabase; merge, approve, close, push, release, deploy or change any setting; sign in as me; send anything in my name without my yes. If unsure, ask me first.
```
