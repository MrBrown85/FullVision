# The Door

The door is the only way a screen reads or saves anything (`docs/decisions/topics/how-we-build.md`). The computer app and the phone page import it. The iPhone and Mac apps run it in Apple's JavaScript engine, as `FullVisionDoor` (`scripts/teacher-pack/door.mjs`). Each file's first comment says what it holds.

## Two Folders, One Door

- **`data-api/` is the live one,** over the new data layer (`layer/README.md`) and its grades. fullvision.ca is built with it.
- **`data-api/` is the older one,** over the data layer in `shared/` and the old tables. The Mac app still runs on it.
- **Screens import `../data-api/…` whichever is meant.** In a build with `FV_LAYER=new`, `scripts/new-door.mjs` puts the file of the same name in `data-api/` in its place. A few `data-api/` files serve both, and are listed there. Without `FV_LAYER=new` everything runs on the old data layer.
- **Both keep the same names and types.** A `data-api/` file takes its types from its namesake, and may build on it.

## How It Works

- **Reads** are plain functions that answer at once from what is on the device. The same read gives the same object back until its own answer changes, whatever else does, so React can compare them. A component reads with `useDoor(() => readStudents(classId, 'lastName'))` (`useDoor.ts`). A count over a whole class waits for typing to rest (`useRest`), so a score shows at once.
- **Saves** answer at once: saved, or why not (`Refusal`). The data layer does the sending, and `readSaving()` says when the server has it. A screen never waits for the server.
- **Demo Mode** opens only in a page or engine that has opened nothing yet. Anything already read stays in memory, real students included.
- **`onChange`** hears of every change, whoever made it: this screen, another tab, the server. Changes made together are told once. It says whether data changed and whether the saves moved. On the old data layer it also says which new items got their real id; on the new one an id is the one it keeps from the start.
- **Signing in** in `signIn.ts` is the web's alone, so `door.mjs` leaves it out. The Mac signs in as the iPhone app does ("On the Mac"). Each step answers where the teacher goes next (`SignInStep`) and what to say; the page follows it. Emails, Google and Sign Out all come back to `/login.html`. Signing out and leaving Demo Mode first answer with what would be lost, and do it only when asked again with `force`.
- **Access.** No screen assumes the teacher owns the class. It asks `may(classId, 'edit')`, and every save asks too. The answer is what the teacher's place in the class allows (`data-api/access.ts`); no screen offers sharing a class yet, so it is always their own. The database has the last word.

## Adding to It

The door grows with each page, because the rules fail unused code. A page adds what it reads and saves, in the file for that subject:

1. **In `data-api/`,** read and save through `layer()` (`data-api/parts.ts`), and take grades from `layer/grades/`.
2. **In `data-api/`,** under the same name and types, for as long as the Mac app is on it: import `./layer.ts`, which starts `shared/`, then the function from the `shared/` file it is in. Wrap it. Take what it gives as `unknown` and build the door's own type with `check.ts`. Use `kept` for a read. A save asks for its `refusal` first.
3. For the Mac and iPhone apps, add it to the page's `features/<page>/mac/door.ts` (`export { readSpan } from '../../../data-api/results.ts';`; two pages may list the same one), and add it to `tests/door.test.js`.

A new kind of id goes in the file for its subject; export `Id` and `idOf` from `ids.ts` for the first one.

Every value must cross to Swift as JSON: no `Map`, `Set` or `Date`.

## On the Mac

The Mac app is set aside and runs on the old data layer. There is no page, so `scripts/teacher-pack/window.mjs` stands in for what the data layer touches of one, and `host.mjs` for the network and sign-in. The app has to:

- say when the internet comes and goes (`FullVisionTeacher.setOnline`), and say so once as it starts;
- say when its window is shown again, so the class is checked for news;
- say when the teacher's token is renewed (`FullVisionTeacher.sessionChanged`), so saves that waited for one go;
- hold a line open to the server for live changes from other devices (`FullVisionHost.live`, `Engine+Live.swift`). The web's own `supabase-js` listens on it (`scripts/teacher-pack/live.mjs`), so what a change does is the same as on the web page. The iPhone app has none and reads again when it opens.

The app keeps the session, in the Keychain, and asks Supabase Auth itself (`TeacherKit`'s `Account` and `Auth`, which the iPhone app uses too). The door does the rest: `readDeletionDay` and `restoreAccount` after signing in, `openSignedIn`, and `signOut`, which first says what would be lost. When the server ends a session, `forgetClasses` removes the classes kept on the Mac, and unsent changes stay for that teacher's next sign-in. Every sign-in and sign-out gets a fresh engine. The old one is stopped first, so nothing still on its way is written. Demo Mode has a store of its own, so trying it never touches a teacher's classes or unsent changes.

Swift asks the door through `Door` (`ios/TeacherKit/`). Its types and calls are made from `data-api/` by `node scripts/door-swift.mjs`. That Swift is never committed: `npm ci`, Xcode, `ios/test-mac.sh`, `ios/test.sh`, and a checkout, merge or pull make it; before a bare `swift build`, run the script. A read or save given to the Mac must name the type of everything it takes and gives, or the script stops and says where. A nil Swift hands over is `null` where the type says `| null`, and left out where only some shapes have the field, so a rule may ask `=== null` or `'change' in undoes`. `bash ios/test-mac.sh` runs the door in the Mac's own engine.

**Page rules** cross the same way, so the Mac and the web can't drift apart. A page lists the rules its Mac screen asks in `features/<page>/mac/rules.ts`; `scripts/teacher-pack/rules.mjs` packs every page's (`FullVisionRules`), and Swift asks them through `door.rules` (`Rules`, made into `Rules+Made.swift` by the same script). A page that draws many things at once gets one rule that answers the whole screen: the Gradebook's is `readSheet` (`features/gradebook/model/sheet.ts`), which gives every row, column, word and spoken label for the choices the teacher made. The Grader's is `readGrader` (`features/grader/model/grader.ts`). What a press does is a rule too, in the page's `model/act.ts`: it saves, and answers with what to tell the teacher. A page's labels and tips live in its `model/labels.ts`, which the web imports and the script makes into `Rules.<Page>Labels`. No Swift screen works out a grade, a count, an order or a word.
