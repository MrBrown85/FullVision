# The Student App in Swift

A native iPhone and iPad app for students, beside the student page (`s/`), not in place of it. Students use their own phones and laptops (`docs/decisions/2026-12-07-card-stays-signed-in.md`), so laptops and Android phones keep the web page. Roadmap agreed with Colin on 2026-12-18. Stage 1 has begun (`student-results-on-server-design.md`). On 2026-12-18 a throwaway SwiftUI app ran in the simulator on sample data; none of the real app is built.

`docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md` still holds for the web: no new framework there and no rewrite. This is a second app, which that decision does not cover.

## The Stages

Each ends with something Colin can hold and test. A stage is several pull requests.

| Stage      | What gets built                                                                                                       | Done when                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1. Server  | The server sends a finished page with results already worked out, and one written contract of what an app can ask for | The web page shows the same results as before               |
| 2. Shell   | The SwiftUI app: colours, type, buttons, cards, tabs, Demo Mode                                                       | Demo Mode can be tapped through in the simulator            |
| 3. Read    | Card scan, Is This You?, Assignments, Your Feedback, My Learning, handouts                                            | One class uses it through TestFlight                        |
| 4. Hand In | Camera scanning, files, Write It Here, revisions, Work Together, uploads that finish in the background                | Work handed in on bad Wi-Fi arrives, and nothing is lost    |
| 5. Respond | Quizzes, Reflect, Bulletins, notifications, the App Icon Count                                                        | A class takes a real quiz on it                             |
| 6. Record  | Recording, trimming, groups, transcripts                                                                              | A phone call interrupts a recording and the recording lives |
| 7. Release | The last polish, Apple's privacy details, App Store review                                                            | It is on the App Store                                      |

**Why the server comes first.** The student page downloads `shared/calc.ts` and works out each result on the device. A Swift app would need that math written again, and two copies that must always agree. Run on the server, `calc.ts` stays the only place a grade is worked out, and both apps only draw. Preview as Student keeps using it in the browser. **Stage 1 touches grades: it needs its own design and Colin's review.**

**Why recordings come late.** They are the largest feature (about 18,500 of the student page's 77,700 lines, shared files included) and may gain the most: they have never been tried on a real iPhone (`docs/status/audio-submissions.md`).

## Polished Means

Every stage passes these before the next one starts:

- It moves like an iPhone app: system navigation, swipe back, haptics, the share sheet.
- It works with large text, VoiceOver and Reduce Motion, and fits an iPad.
- It opens to the last page seen, also offline.
- It is tested on a real older iPhone before stage 3 ends. Until then, the iPhone simulator is enough (Colin, 2026-12-18).
- Every feature works in Demo Mode, and grades follow the class's grading style, as on the web.

## Recommended, Not Decided

1. **iOS 26 or later.** It has Apple's newer on-device transcription (`SpeechTranscriber`), which some older devices lack: the app asks `isAvailable`. Students on an older iOS keep the web page.
2. **The printed cards stay as they are.** A scan opens the app when it is installed and the web page when it is not. This needs an `apple-app-site-association` file on fullvision.ca, and a test that the code after the `#` reaches the app.
3. **Do not translate the web code.** About 11,000 lines of it handle audio, photos, motion and browser faults, most of which Apple's frameworks already do. Build from the screens and the contract.

## Waits on Colin

- The district's (SD36) view, before a real student uses it in stage 3.
- A paid Apple Developer account, before stage 3. As an organization if possible: a personal one shows his own name as the seller.
- The three recommendations above.

## Risks

- **Mixed recordings.** Some recordings are stored as WebM with Opus sound, which Apple's own player reportedly cannot open. Try it on a real iPhone before stage 6, sooner if one is at hand, because the answer changes stage 6. The web page already decodes these for devices that cannot play them (`shared/audio-squeeze.ts`).
- **Two apps to keep up.** After stage 1, each new student feature is built twice or left on the web.
- **Apple's review** needs a demo account or a full demo mode, and refuses an app that is only a repackaged website.

## Not Proven

Read from the code or Apple's pages, not tried:

- `student-submit` takes a native app's calls: it checks the browser's origin only on a preflight, which an app does not send.
- It takes M4A recordings (`supabase/functions/_shared/audio-check.ts`).
- Notifications: `badge-push` sends Web Push only. The app needs Apple's push service, so a new way to send and somewhere to keep each device's token.

## Dates

None yet. The student page took about eight weeks, from 2026-10-25 to now. Time stages 1 and 2, then set dates.
