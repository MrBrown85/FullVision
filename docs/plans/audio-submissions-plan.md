# Audio submissions, groups of any size, Work Together, and writing marks

Build plan for the Audio Submissions Board (Colin, Nov 30 – Dec 1 2026). Students record or upload a recording in named parts, alone or as a group; the teacher plays it in the grader and pins comments to a moment; students can form their own groups with a code; Write It Here gains highlight, superscript, subscript and a symbols panel.

- **Board:** https://claude.ai/artifact/WjKmyqrpsx794VAiHLJsHS ("Audio Submissions Board", 74 artboards). Each artboard is one `.dc.html` file; a builder reads the file for exact sizes, colours and words. The numbers below are the board's.
- **Graphic spec:** artboard 15 (tokens and components) and the redlines 16 (student) and 17 (grader). They win over any earlier artboard. Where the boards bend the rules, 15 says how to build it (gaps snap to the 4 px scale, rubric card radius is `--radius-lg`, pins and keys 12 px).
- Never the word "podcast" on a screen. Screens say Recording / Your Recording and the assignment's own name.
- Students use phones, iPads and computers. No Chromebook layouts.
- Audio only. No video is stored: a video file keeps only its sound.

## Which artboard is the screen

The board keeps its history. The latest artboard for each screen is the one to build; the others are earlier drafts.

| Screen                                                            | Build this                                                   | Earlier drafts         |
| ----------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------- |
| Student: how to send                                              | 27                                                           | 1                      |
| Student: Record Here (script switch; prompter controls from 11)   | 28                                                           | 2, 11                  |
| Student: Listen Back, silence trimmed with Undo                   | 12, 42                                                       |                        |
| Student: Your Recording (cover, length bar, Keep Going, Play All) | 41, with Check With a Transcript from 35                     | 3, 29, 9 for uploading |
| Student: a part opened (sheet), rename                            | 30, 26                                                       | 3's row menu           |
| Student: Edit a Part (Split behind ⋯)                             | 31                                                           | 4                      |
| Student: things go wrong                                          | 6, 7, 8, 9, 10                                               |                        |
| Student: Assignments cards                                        | 18, 19, 20, 23, 24, 25                                       |                        |
| Student: feedback                                                 | 32, 33, 22                                                   | 21                     |
| Student: transcript                                               | 35, 36, 37, 43                                               |                        |
| Student: computer, iPad                                           | 51, 52                                                       |                        |
| Student: group of any size                                        | 55, 56                                                       |                        |
| Student: Work Together                                            | 69, 59, 60, 70                                               |                        |
| Student: Word files                                               | 63–67                                                        |                        |
| Student: Write It Here tools                                      | 74                                                           |                        |
| Grader: a recording                                               | 44 (the quiet layout of 34: keys behind ?, colour by person) | 5, 14                  |
| Grader: transcript                                                | 38, 39, 40                                                   |                        |
| Grader: a link, sent again, a group                               | 53, 54, 57                                                   |                        |
| Assignments row, inline player                                    | 49                                                           | 45, 47, 48             |
| Dashboard Inbox                                                   | 46, 73                                                       |                        |
| New Assessment rows and preview                                   | 50, 68                                                       |                        |
| Change Groups, Groups Asking                                      | 58, 71                                                       |                        |
| Teacher phone                                                     | 61, 62, 72, 13                                               |                        |

## Colin's rulings

- Parts can be recorded over several days; draft parts are saved to the server so the 15-minute idle sign-out never loses one.
- Partners share one recording. Anyone in the group can move, rename or Unsend; only the person who recorded a part edits or deletes it. Unsend stops when grading starts.
- Parts are edited as start and end times (trim, cut, split). The sound is never re-encoded.
- No phone notifications. Partner activity shows in the page only.
- Names for parts: 30 characters; unnamed stays "Part N".
- Every button and menu item has a line icon before its words.
- No limit on group size. Colour by person stays for any size: eight colours (`#0066cc`, `#7c4dcc`, `#00838f`, `#ad1457`, `#795548`, `#546e7a`, `#424242`, `#827717`), none of them a level colour, paired with initials; a ninth person repeats a colour. On a student's own phone, they are always blue.
- Students can group after an assignment is made (teacher: Change Groups; students: a 4-letter code).
- Work Together works on any assignment that takes work when the teacher allows it, with the teacher's OK. Not on quizzes: the row does not show on a quiz.
- Transcripts are made on the device only (Whisper in the browser, model files served from fullvision.ca). Audio and text never go to an outside service. A student may send theirs with the recording; a teacher may make one in the grader, saved with the submission for the teacher only, labelled "Made on Your Computer · Not Checked by the Students".
- Word files become writing anywhere work can be sent; the .docx, .doc or .pages original is kept as a teacher-only download (built, PRs 2078–2082).
- Highlight (four colours: yellow, green, blue, pink), superscript, subscript and a Symbols panel are part of writing.

## Calls made in planning (Colin can overrule)

Each was weighed against the councils' published views (changing software safely: Beck, Fowler, Humble, Nygard; databases: Kleppmann; privacy: OWASP, the BC Privacy Commissioner; clarity: Krug, Nielsen; accessibility: WCAG 2.2).

1. **A recording is stored as the device makes it**, at about 32 kbps: WebM or Ogg with Opus where the browser records it, MP4 with AAC on an older iPhone. Older Safari plays Opus unevenly, so the player decodes with `decodeAudioData` and plays the result when `canPlayType` says no. One format for all devices (a WASM Opus encoder) is slice A12, after the core works. (Nygard: do not put an unproven encoder between a student and their saved work.)
2. **A recording rides on the piece's existing Student Work rules.** "Can They Send a Recording?" Yes on a piece set to No turns the first row to "Yes, Photos or PDFs", so late, closed, Unsend and revision rules are the ones already proven. Photos, a PDF or writing sent beside the recording are its "Also Sent" items (artboard 49). (Kleppmann, Beck: no new openness rule patched into fifteen live functions overnight.)
3. **Parts belong to whoever recorded them**; the group's recording is its members' parts in one shared order. A sent recording stays with the group that sent it.
4. **Comments at a moment reach the student when the piece is returned**, read at that moment; there is no separate "given" copy in the first build.
5. **Chosen audio files** (mp3, m4a, wav, ogg, webm, aac, flac; a video keeps only its sound where the device can decode it) upload as they are up to 100 MB until slice A12 squeezes them on the device.
6. **Say No to a student-made group** dissolves it; each student keeps what they added themselves. Copying shared work to every member is slice G6.
7. **Everything is behind build flags** (`recordings`, `workTogether`, `writingMarks`), built off. A device turns one on with `?fv-build=<name>` in the address. A default turns true only in its own pull request, after the database is applied and the flow is checked on production. **They went on by default on Dec 1 2026** (Colin: "i'm the only one who would use it, so flip those switches on"); a device can still turn one off with `?fv-build-off=<name>`.
8. **Demo Mode** gets one short sample recording by one made-up student (two parts, made with the Mac's speech voice, never a real student).
9. **Printing** a returned recording prints "Recording · 8:57 · 3 Parts", the comments with their times, and the student's transcript if sent. No QR code or link.
10. **Not in this build:** spoken comments from the teacher; a full equation editor; notifications.

## How it is built

### The seam

Every screen is written against two small data modules that work fully in Demo Mode. The live halves call the database and arrive with the migrations, so the screens can merge before any migration is applied (CI's drift check refuses a call to an RPC the live database lacks).

**`shared/recording-model.js` → `window.RecordingModel`** (pure, unit tested):

```js
/** @typedef {{ id:string, name:string, by:string, speakers:string[], ms:number,
 *   keep:number[][], peaks:number[], mime:string, at:string, state:'ready'|'uploading', isNew?:boolean }} RecPart
 *  by / speakers are enrollment ids; keep is kept [startMs,endMs] ranges, default [[0,ms]];
 *  peaks is at most 400 numbers 0–100.
 * @typedef {{ id:string, name:string, initials:string }} RecMember
 * @typedef {{ assessmentId:string, parts:RecPart[], members:RecMember[], me:string,
 *   status:'none'|'draft'|'sent'|'returned'|'revise', sentAt:string|null, sentBy:string|null,
 *   link:{url:string, at:string}|null, transcript:RecTranscript|null,
 *   targetMs:number|null, targetPer:'all'|'each', canUnsend:boolean, lastDevice:'phone'|'computer'|null }} Recording
 * @typedef {{ by:'students'|'teacher', lang:string, lines:{ at:number, part:string, text:string }[] }} RecTranscript
 * @typedef {{ id:string, at:number, crit:string|null, text:string }} RecComment   at = ms into the whole recording */
RecordingModel.partMs(part)            // kept length
RecordingModel.total(parts)            // ms
RecordingModel.fmt(ms)                 // "8:57", "1:02:10"
RecordingModel.label(part, n)          // name or "Part 3"
RecordingModel.segments(parts)         // [{ part, from, to, offset }] in play order
RecordingModel.locate(parts, ms)       // { index, part, within }
RecordingModel.offsetOf(parts, id)     // ms where a part starts
RecordingModel.move(parts, id, dir)    // new array
RecordingModel.talkTime(parts, members) // [{ id, ms, parts }], a part with n speakers gives each ms/n
RecordingModel.colour(members, id, me) // { solid, soft, text } from the eight; me is always blue on a student's device
RecordingModel.cut(part, a, b) / .trim(part, a, b) / .split(part, at)   // edits as keep ranges
RecordingModel.minutesToGrade(recordings) // listening time for a button
```

**`s/rec-data.js` → `window.RecData`** (student): every call returns a Promise.

```js
RecData.list(); // [{ assessmentId, settings, summary:{ status, parts, ms, lastAt, newFromPartner } }]
RecData.load(aid); // Recording
RecData.addPart(aid, { blob, mime, ms, peaks, name }, onProgress); // RecPart
RecData.updatePart(aid, id, { name, keep, speakers });
RecData.movePart(aid, id, beforeId); // beforeId null = to the end
RecData.deletePart(aid, id);
RecData.splitPart(aid, id, at, key); // { first, second, replayed }: the second half on the same stored file (2026120203)
RecData.urls(aid); // { [partId]: url }  (object URLs in Demo Mode)
RecData.send(aid, { transcript }); // transcript optional
RecData.unsend(aid);
RecData.sendLink(aid, url);
RecData.feedback(aid); // { comments:RecComment[], criteria:[{ id, name, level }] }
```

Live, these are `student-submit` routes: `rec-list`, `rec`, `rec-part-start` (returns `{ part_id, upload_url }`), `rec-part-finish`, `rec-part-update`, `rec-part-move`, `rec-part-delete`, `rec-part-split`, `rec-links`, `rec-send`, `rec-unsend`, `rec-link`, `rec-feedback`. Request bodies stay under the function's 120,000-byte cap.

**`shared/data-recordings.js` → `window.RecordingData`** (teacher, desktop and phone):

```js
RecordingData.of(cid, aid, sid); // Recording | null, from the cache, like getStudentSubmission
RecordingData.refresh(cid); // Promise
RecordingData.openPart(cid, part); // Promise<{ url, release }>
RecordingData.comments(cid, aid, sid); // RecComment[]
RecordingData.saveComments(cid, aid, sid, list); // Promise
RecordingData.transcript(cid, aid, sid); // RecTranscript | null (students' first, else the teacher's)
RecordingData.saveTranscript(cid, aid, sid, t); // teacher-made only
RecordingData.minutes(cid, aid); // listening minutes still to grade
RecordingData.settings(cid, aid); // { takesRecording, minutes, per, takesLink, selfGroups, groupMax }
```

Demo Mode keeps these in `localStorage` under `gb-student-recordings-<cid>`, seeded by `seedDemoRecordings`. The live half is `shared/data-recordings-live.js` (RPCs `list_course_recordings`, `save_recording_comments`, `save_recording_transcript`, `set_assessment_recording`), which arrives with the migration.

Assessment settings are stored with the piece's Student Work answers: `takes_recording` (boolean), `recording_minutes` (whole number or null), `recording_minutes_per` (`all` | `each`), `takes_link` (boolean), `self_groups` (`no` | `yes` | `ok`), `self_group_max` (whole number or null).

### A take is saved to the server as it is recorded

What was built first keeps a recording's pieces only on the device and uploads the whole part when it is kept. Sign-out wipes the device, so a take interrupted and resumed after the session ended was lost. Colin's call (Nov 30), stress-tested with him on Dec 1 2026: a take also goes to the server in small pieces as it is recorded, so a dropped app, an idle or midnight sign-out or a shared iPad never loses it. His ruling that day: unsent pieces stay on the device for the same student for up to 24 hours (`docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md`).

**A safety copy, not a new upload path.** Every 10 seconds the device sends what it has (a piece, about 40 KB at 32 kbps) straight to storage on a one-time link, numbered from 0. Keeping a part is unchanged: the device uploads the whole take as today, and the safety copy is deleted. When the student opens the piece with no local take (after a drop, a sign-out, the next day, another device), the page asks for an unfinished take, fetches the student's own pieces, joins the unbroken run from piece 0 and shows the existing Recording Stopped screen ("Recording Stopped at 4:12 · Saved up to 4:12": Keep Recording, Save It as It Is, Start This Part Over). Only the unbroken run is recovered; the time shown is that run's.

**The server handles no audio.** It never joins, decodes or checks a piece: a piece is opaque bytes, stored with a content type no browser renders, readable only by the student who recorded it, through that student's session, never by a partner or a teacher. The recovered take becomes a part through the normal route, where the audio checks already run.

**Uploads never interrupt or slow a recording.** Any failure (offline, links expired, the edge function down, storage refusing) only queues; the recorder is never told, and `push` never throws. Uploading does not depend on the device's own storage working.

**Limits.** One unfinished take per student per piece (a new `begin` replaces the older take, on the server too). A piece is at most 256 KB; a take at most 3 hours (1,100 pieces, numbered 0 to 1,099). Unfinished takes count against the student's own hourly upload limit, never the class's photo or audio room. An unfinished take is kept 30 days from its last piece, then deleted. Start This Part Over, Cancel, keeping the part, deleting the piece, the student leaving the class and deleting the class delete it at once through the file-removal queue. If a piece of the student's unfinished take landed in the last 60 seconds from ANOTHER device, this device offers neither recovery nor Start Over: it says the recording is going on another device (`elsewhere`). The same device reopening (the app dropped, a sign-out, a reload) always gets its own take back at once: that is the main case the safety copy exists for (Colin, Dec 1 2026). Each device has its own random id, made once and kept in the device's own storage (`localStorage`), never a fingerprint of the device; every take and every call carries it, and the server keeps only its SHA-256, as the device of the take's newest piece. A take that began while the piece took work keeps accepting pieces until it ends; the existing send rules decide whether the part can then be sent.

**Links.** Asked for in batches of 60 (about 10 minutes), which also keeps the session alive, and asked for again when they run out or expire (they live 15 minutes). The last piece as the page closes (`pagehide`, screen lock, app switch) goes with `keepalive`. A device that gives no pieces while recording (some Safari versions hand over everything at Stop) is found by getting no data within two intervals; the recorder then asks for data on a timer. Only a real older iPhone proves this.

**Sign-out and the device.** Pieces are saved on the device before they are sent and removed the moment the server confirms them, so what the device holds is only what the server does not. Those unsent pieces stay, tied to that student, for up to 24 hours: `carry()` sends them when the same student next signs in, and wipes them the moment a different student signs in or the 24 hours pass. A carried take never replaces another: if the student began a newer take of that piece on another device meanwhile, the newer one wins, the carried take is given up on the server (`take_gone`), and its unsent pieces stay on the device until the 24 hours pass. A take id whose pieces are still queued for deletion is never begun again (the server answers `gone`).

#### The seam (`s/take-sync.js` → `window.TakeSync`)

`ms` is whole milliseconds, sizes are bytes, times are ISO strings, piece numbers (`seq`) start at 0. The contract is `tests/helpers/take-contract.js` (every method, field, unit and code), run by `tests/take-contract.test.js` against the Demo half now and against the real handler when the live half lands.

```js
/** @typedef {{ id:string, aid:string, mime:string, student:string, startedAt:number }} Take   id is made on the device
 * @typedef {{ takeId:string, pieces:number, ms:number, mime:string, lastAt:string, elsewhere:boolean }} Unfinished
 *   pieces and ms are the unbroken run from piece 0; lastAt is when the newest piece (any number) landed;
 *   elsewhere: a piece landed in the last 60 seconds from ANOTHER device (never the device asking) */
TakeSync.as(studentId); // who is signed in (the enrollment id); every take and unsent piece is tied to them
TakeSync.deviceId; // this device's own random id (TakeSyncMake({ deviceId }) gives one in specs); each Take carries it as take.device
TakeSync.begin(aid, { mime }); // Take (a newer take for the same student and piece replaces the older)
TakeSync.push(take, seq, blob, ms); // queue piece seq; ms = the length recorded in this piece; returns nothing, never throws
TakeSync.flush(take); // Promise<number>: try now, how many pieces are still unsent
TakeSync.closing(take); // send what is queued now with keepalive (pagehide); returns nothing
TakeSync.kept(take); // delete the server copy and the unsent pieces, retried until done
TakeSync.dropped(take); // the same
TakeSync.unfinished(aid); // Promise<Unfinished | null> (null when there is no run from piece 0)
TakeSync.recover(aid); // Promise<{ blob, mime, ms } | null>: the unbroken run joined in order
TakeSync.carry(); // Promise<{ queued, wiped }>: call at sign-in, before unfinished
TakeSync.status(take); // { queued, sent, refused:[{ seq, code }], started, waiting }
TakeSync.signedOut(); // stop sending; unsent pieces stay on the device
TakeSync.kick(); // try every queued take now (a live half has arrived, the network is back)
TakeSync.useDemo(on); // true: the Demo half, false: the live half, null: by the address (#demo-card...)
TakeSync.lose(); // Demo Mode and specs only: the device is lost
```

`unfinished` and `recover` reject with an `Error` whose message is `network` or `session_ended`, and nothing else; the recorder is never told of any failure of `push`, `flush`, `closing`, `kept` or `dropped`. A take's pieces are the recorder's own (`AudioRecorder` keeps its own copy); `TakeSync` keeps only the unsent ones.

**The queue and the halves.** The queue (order, retry with 1, 2, 4 ... 30 second backoff, offline, the batch of links, `closing`, `carry`) is `s/take-sync-queue.js` and is shared; a half only does the calls. Unsent pieces are kept in `AudioRecStore` under the key `take|<student>|<take>|<piece>|<seq>` (`s/take-sync-device.js`; code that lists `AudioRecStore.keys()` skips keys that start `take|`). The Demo half is `s/take-sync-demo.js` (`TakeSyncDemo.half`; `sim` loses a device, kills the network, expires links, adds a second device); the live half is `window.TakeSyncLive` (`s/take-sync-live.js`, with the database slice) with the same six methods, each returning a Promise and rejecting with an `Error` whose message is the code:

```js
half.start(take); // { takeId }: idempotent by take.id; replaces the student's older take for that piece
half.links(take, from, count); // { links:string[] (links[i] is for piece from+i), landed:[{ seq, bytes }], expiresAt }
half.put(take, seq, link, blob, ms, { keepalive }); // one piece to its one-time link; a repeat of a landed piece with the same size succeeds
half.drop(take);
half.list(aid, student, device); // Unfinished | null; elsewhere only when the newest piece came from another device
half.read(aid, student, device); // { mime, ms, pieces:Blob[] } of the unbroken run, in order | null
```

Codes a half rejects with: `piece_too_big` (over 262,144 bytes), `piece_conflict` (a landed piece again with another size), `too_many_pieces` (piece 1,100 on), each given up for that piece only; `link_expired` (asked for again); `take_gone` (another device began a newer take, or it was deleted: the queue drops this take); and `network`, `session_ended` or anything else (wait and retry). The server learns each piece's `ms` from the device (`push`'s fourth argument, at most 15 seconds, checked on the server): the lengths of the pieces sent since the last call ride with the next `rec-take-links` call, never a call of their own. A piece whose length has not reached the server (the last few, until the next call) counts as 10 seconds, the device's interval. A repeat of a landed piece asks `rec-take-links` with no new links whether it landed with the same size; every call counts against the student's writes. The server never reads audio.

Routes (the database slice): `rec-take-start`, `rec-take-links` (more upload links, and reports what landed), `rec-take-list`, `rec-take-read` (download links for the student's own pieces), `rec-take-drop`. Not proven until a real device: pieces from an older iPhone (AAC in MP4) joining into a playable file; the no-pieces fallback; `keepalive` on iOS as the screen locks.

### The teams seam

Work Together's screens (G2 on the student page, G3 for the teacher) are written against two data modules that work fully in Demo Mode, behind `workTogether`. With the flag off every read answers empty and every change is refused with `off`. A refusal rejects with an `Error` whose `code` names it.

**`s/team-data.js` → `window.TeamData`** (student; every call returns a Promise):

```js
/** @typedef {{ id:string, name:string, initials:string, joinedAt:string, isMe:boolean, startedIt:boolean }} TeamMember
 * @typedef {{ state:'none'|'asking'|'ok'|'no', code:string|null, members:TeamMember[], canStart:boolean,
 *   needsOk:boolean, max:number|null, byTeacher:boolean, alreadySent:boolean,
 *   }} TeamState
 *  state 'asking': the group works now and waits for the teacher's OK; 'no': the teacher said No, the group is gone
 *  (members are who was in it, code is null, canStart is true again). byTeacher: a group the teacher made (no code).
 *  alreadySent: the student has sent work on the piece and cannot start or join until they Unsend. */
TeamData.get(aid); // TeamState
TeamData.start(aid); // TeamState with a new code; refusals closed, already_in_group, already_sent, not_allowed
TeamData.join(aid, code); // TeamState; wrong_code, full, closed, too_many_tries, already_in_group, already_sent, not_allowed
TeamData.leave(aid); // TeamState ('none'); not_in_group, closed, graded
TeamData.remove(aid, memberId); // TeamState; not_in_group (also for the student's own id: they Leave), closed, graded
TeamData.cleanCode(text); // what was typed, as a code: capitals, code letters only, four at most
TeamData.LETTERS; // 'BCDFGHJKMNPQRSTVWXYZ': no vowels, no I, O or L
TeamData.demo(preset); // Demo Mode: 'none' | 'started' (59) | 'waiting' (70) | 'ok' | 'refused' | 'closed' | 'sent'
```

Nobody is put in a group without their own act, and there is no Same Group as Last Time (Colin, Dec 1; `docs/decisions/2026-12-01-work-together-privacy.md`). A real card asks `window.TeamDataLive` (`s/team-data-live.js`), the same calls over the `student-submit` routes `team`, `team-start`, `team-join`, `team-leave`, `team-remove`. Demo Mode's world is in memory (`s/team-data-demo.js`): Cece; in `none`, KTVM is Noor and Sam's group to join, HZPN is full (the piece allows four); in `sent` Cece has sent work already; in `started`, `waiting`, `ok` and `refused`, KTVM is Cece's own with Jordan and Liam (59, 70). Ten join tries an hour, right or wrong. A sign-out forgets it.

**`shared/data-teams.js` → `window.TeamRequests`** (teacher, desktop and phone):

```js
/** @typedef {{ id, code, members:{ id, name, initials }[], startedBy, askedAt,
 *   added:{ photos:number, writing:boolean, parts:number } }} TeamAsk
 * @typedef {{ id, code, state:'asking'|'ok', members:string[], startedBy, removed:{ id, by, at }[] }} TeamMade */
TeamRequests.asking(cid); // Promise<[{ assessmentId, title, groups:TeamAsk[] }]>, oldest ask first
TeamRequests.count(cid, aid); // number asking on the piece (aid omitted: the class), from what was last loaded
TeamRequests.refresh(cid); // Promise: read again (signed in)
TeamRequests.answer(cid, aid, teamId, 'ok' | 'no', askedAt); // Promise<{ ok, state }>; not_found, answered, changed (the group changed since askedAt)
TeamRequests.okAll(cid, aid); // Promise<{ ok, count }>
TeamRequests.changeGroups(cid, aid, groups); // groups: string[][], a list under two is Not in a Group
//   → Promise<{ moved:[{ id, from, to }], joined:[{ group, order }], stayed:[{ id }] }>
//   from/to index the groups before and after (null: no group); joined: whose parts join, in order; stayed: graded, left as they were
TeamRequests.madeByStudents(cid, aid); // TeamMade[]: the groups students made that stand as they made them
```

A group students make is one of the piece's groups like any other (`assessment.groups`, saved as `collab_config`) from the moment it is made, OK'd or not, so grading units, the grader and group work read it unchanged; the piece takes one send per group (`group_work = 'group'`). An Individual piece becomes Group; a Pair piece becomes Group with its pairs kept. OK leaves it there; Say No takes it off (call 6). Change Groups' rules are `shared/team-groups.js` (`TeamGroups.plan`, `TeamGroups.joinedParts`), pure: no student is in two groups, a graded student stays with whoever they were with (alone if they were alone), and a group students made that the teacher changes becomes the teacher's (no longer Made by Students; its code stops). Signed in, `window.TeamRequestsLive` (`shared/data-teams-live.js`: `list_team_requests`, `answer_team_request`, `change_groups`) answers; Demo Mode keeps the groups in `localStorage` under `gb-teams-<cid>` (`shared/data-teams-demo.js`), seeded once on Science 8's Light Refraction Lab with artboard 71's three groups (Priya, Jordan and Liam; Noor and Sam; Tessa, Anisa, Marcus, Jas and Ethan).

### The audio engine (shared, no data)

- `shared/audio-recorder.js` → `AudioRecorder`: picks the mime the device records, keeps chunks in IndexedDB every few seconds (so "Recording Stopped at 4:12 · Saved up to 4:12" is true after a phone call or a crash), pause and resume, a level callback, "We Can't Hear You" after quiet, the wake lock, the microphone list for a computer.
- `shared/audio-peaks.js` → `AudioPeaks.fromBlob(blob)`: `{ ms, peaks, silences, lead, tail }`.
- `shared/audio-player.js` → `AudioPlayer.create({ segments, urlOf })`: plays kept ranges of several files as one timeline; `play`, `pause`, `seek`, `rate` (1, 1.5, 2, pitch kept), `skipSilence`, `boost` (a compressor and gain, also evens partners' loudness), `loop(a, b)`, `on('time' | 'part' | 'end')`; the playhead moves at constant speed; decodes to a WAV when the device cannot play the file.
- `shared/audio-wave.js` → `AudioWave`: bars from peaks (2 px gap, radius 2), played and ahead colours, part boundaries, pins, the loop band, per artboard 15.
- The Content-Security-Policy gains `media-src 'self' blob:` (pages only play object URLs they fetched). The transcript slice needs no addition for WebAssembly: a real run of the model under this policy (Chromium and WebKit) needed no `'wasm-unsafe-eval'`, so the policy keeps none.

### The database (migrations, each applied only on Colin's OK)

All additive. Existing functions are patched only where there is no other way, behind md5 guards (`docs/migrations.md`).

- **`audio`**: a private bucket `student-audio` (audio mime types, 100 MB); `recording_part` (owner enrollment, name, order key, length, keep ranges, peaks, speakers, mime, bytes, sha256, status, the submission that sent it); `submission_recording` (the sent snapshot and the students' transcript); `recording_comments` (teacher pins at a time, with a criterion); `recording_transcript` (teacher-made); `submission_link`; the six assessment columns; the student functions behind the `rec-*` routes; the teacher RPCs above; file removal through `submission_file_removal`; the 365-day rule and class deletion cover the new bucket; a `recording` rate-limit kind; class byte totals count audio.
- **`teams`**: `assessment_team` (assessment, code, members, state `asking` | `ok` | `no`, made by students, who removed whom) feeding `collab_config` so grading units and `_group_members` work unchanged; the student functions behind `team`, `team-start`, `team-join`, `team-leave`, `team-remove`; teacher RPCs `list_team_requests`, `answer_team_request`, `change_groups` (keeps each student's parts, graded students stay on their own); join tries limited per hour; a code works only in its class and assignment and stops when the piece closes.
- **`writing_marks`**: `_writing_runs` accepts `h` (`y` | `g` | `b` | `p`), `sup` and `sub` (never both); every mirror of the rule changes with it (`shared/writing-rule.js`, `writing-model.js`, `writing-html.js`, the paste cleaner, `word-writing.js`, the editor, `writing-routes.ts`, the fixture).

### Slices

One pull request per slice, one writer per file. A slice lists the files it owns; anything else it needs, it asks for.

| Slice | What                                                                                                                        | Owns                                                                                                                                                                |
| ----- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A0    | The seam: model, both data modules with Demo Mode, the demo recording, flags and the `?fv-build=` switch                    | `shared/recording-model.js`, `s/rec-data.js`, `shared/data-recordings.js`, `shared/seed-recordings.js`, `shared/build-flags.js`, `assets/sample-audio/`             |
| A1    | The audio engine and the CSP line                                                                                           | `shared/audio-*.js`, `netlify/edge-functions/inject-env.js`                                                                                                         |
| A2    | Student: send choice, Record Here, Listen Back, Your Recording, part sheet, rename, send, Unsend, things go wrong           | `s/rec-*.js` (new), `s/rec.css`, the hooks in `s/send.js` and `s/app.js`                                                                                            |
| A3    | Student: Edit a Part, silence trim, choose a file, paste a link, computer and iPad layouts                                  | `s/rec-edit*.js`, `s/rec-file*.js`, `s/rec-wide.css` (after A2)                                                                                                     |
| A4    | Student: Assignments cards, feedback, Listen to Your Work, Returned for Revision                                            | `s/rec-card*.js`, `s/rec-feedback*.js`, the hooks in `s/page-view.js` (after A2)                                                                                    |
| A5    | Grader: player, part strip, waveform, pins, comments at a moment, keys behind ?, resume, talk time, a link, sent again      | `teacher/grader-audio*.js`, `teacher/grader-audio.css`, the hooks in `assign-grader-work.js`, `grader-view.js`, `grader-tools.js`                                   |
| A6    | Assignments row (chip, inline player, Listen to All, listening time) and the Inbox recording stack                          | `teacher/assign-audio*.js`, the hooks in `assign-grader-queue.js`, `dash-inbox-queue.js`, `dash-inbox-stacks.js`                                                    |
| A7    | New Assessment rows and preview (50, 68), behind the flags                                                                  | `teacher/assign-form-rec.js`, the hooks in `assign-form-work.js`                                                                                                    |
| A8    | Teacher phone: grading a recording, comment at a moment, lock-screen controls                                               | `teacher-mobile/grade-audio*.js`, the hook in `grade-photos.js`                                                                                                     |
| A9    | Database and routes for audio, the live data halves, the edge function                                                      | `migrations/…_audio.sql`, `supabase/functions/student-submit/recording-routes.ts`, `_shared/audio-check.ts`, `shared/data-recordings-live.js`, `s/rec-data-live.js` |
| A10   | Transcripts: the on-device model, student screens, the grader's pane                                                        | `shared/transcribe*.js`, `vendor/transformers/`, `s/rec-transcript*.js`, `teacher/grader-transcript*.js`                                                            |
| A11   | Print line, help article, STATUS and ARCHITECTURE                                                                           | `help/articles/recordings.md`, docs                                                                                                                                 |
| A12   | One format on every device (WASM Opus), big files squeezed before upload                                                    | `shared/audio-squeeze*.js`, `vendor/opus/`                                                                                                                          |
| G1    | Database and routes for teams                                                                                               | `migrations/…_teams.sql`, `team-routes.ts`, live halves                                                                                                             |
| G2    | Student: Work Together, the code, joining, waiting, Who's Speaking, a group's parts                                         | `s/team*.js`, `s/rec-group*.js`                                                                                                                                     |
| G3    | Teacher: Change Groups, Groups Asking, the row's "3 Groups Asking", the Inbox card, the phone sheet, the grader for a group | `teacher/team*.js`, `teacher-mobile/team*.js`, `teacher/grader-audio-group.js`                                                                                      |
| W1    | Writing marks end to end, and the Word file's highlights, superscripts and equations as text                                | the writing files named above, `migrations/…_writing_marks.sql`, `s/writing-symbols.js`                                                                             |

Merge order: A0 and A1 first (everything stands on them); A2, A5, A6, A7, A8 and W1's screens in any order; A3 and A4 after A2; the three migrations are applied together at one moment, then one pull request carries the live schema snapshot and every open pull request takes `main` again.

## Checks every slice owes

`docs/testing.md` in full, and for this work:

- Recording and playback specs run with Chromium's fake microphone (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`) and at 4× slowed CPU. Test audio is WebM, Ogg or WAV: GitHub's Chromium cannot play AAC or MP3.
- Student screens also run in WebKit at 320 to 430 px.
- Every drag has a tap way (Move Up, Move Down, Start Here, End Here). Recording state is a word and a dot, not colour alone. Pins and keys are real buttons with names.
- New files stay under 400 lines and functions under 50 (`tests/file-size.test.js`, `tests/function-size.test.js`).
- Screenshots of each built screen at the artboard's own size, saved for the review against the artboard.
- A real iPhone and iPad are the only proof of recording there. Until Colin has tried it on his own phone, the flags stay off.
