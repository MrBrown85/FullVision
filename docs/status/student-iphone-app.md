# The Students' iPhone App

In `ios/`. Runs in the simulator: in Demo Mode, and signed in against `student-submit`'s own code on this Mac (`ios/local-server.mjs`). It has never run on a real iPhone.

**Works:** signing in with a card (scan or type, Is This You?, Give This Card Back), staying signed in, Add Another Card, Sign Out, and Try Demo Mode; the page read again when the student looks back; Assignments (To Do, Coming Up, the bands); PDF handouts (their first pages on the card, then the whole handout to read, zoom, print and save), My Learning (the grade, What Makes Up Your Grade with each category's work, Your Work), Your Feedback (the result, comment and rubric), Settings with Switch Class. Handing in: photos (the scanner, the photo library), a PDF's pages, typed work and a note; a revision; seeing, replacing and unsending what is in; a lost connection or a closed app finishes by itself. Bulletins: the feed, the pinned reminder, links, photos and PDFs, reactions and Seen, with how many are new on the tab and in Switch Class. Reflect: what is open, done and coming up, with how many are open on the tab; every kind of question the web page asks, the Core Competency reflection and the Goal Check-In; answers kept on the device until they are sent, so Close, a lost connection or a closed app loses nothing. Quizzes: Start, Carry On, Try Again and See Your Quiz on the card; every kind of question, passages and pictures; answers saved as the student goes, a question the teacher changed, Pick Up Where You Left Off, the check before Send, Sent and Closed; a quiz written later shows when it opens; a returned quiz with its total, marks, right answers and the teacher's notes. Group work: a piece done One per Group says how many are in the group and that one of them sends it, and once a group-mate has, it is in for everyone (when, how many photos, who sent it, and Add a Page); Work Together on Check and Hand In: Start a Group, Join With a Code, the group's code and people, Remove, Leave the Group, and Waiting for Your Teacher's OK. Reflect on Feedback under returned work: Does the Feedback Make Sense?, the plan and What Went Well? with their sentence starters, or a question; Reflection Sent and Question Sent; Your Teacher Answered with Does It Make Sense Now? and one more question; Your Plan From Last Time on the next piece to do. See the Rubric on work still to do: The Whole Rubric, every criterion with what each level asks.

**Left, in order:**

- A real card typed into the app against the live server, which has been ready since Dec 18 (`student-submit` version 55). The server's replies have been read by the app's own code.
- A hand-in from the app to the live server. It has gone to `student-submit`'s own code on this Mac, with a stand-in database and storage.
- The card scanner and the page scanner (Use the Camera) on a real iPhone: the simulator has no camera.
- The phone's own Camera opening the app from a printed card. It needs the Apple Developer account and a file on fullvision.ca; until then that scan opens the web page.
- The page last seen, shown offline. It would keep a student's results on the device, so it needs a decision.
- Handouts that are a web page, a text file or a book. Their names show, and say to use the web page. No class had one on Dec 18: all 120 handouts were PDFs. A web page must open as sealed as the web's (`shared/handout-frame.html`).
- A group-mate's pages on See Your Work (`group-links`), and Start Recording Together.
- Handing in what the web page also takes: recordings, links and Word files. On Dec 18 live classes had none. Those cards say to use the web page or show no button.
- Bold, headings, lists and tables in typed work. The app writes plain paragraphs; a draft that has them is shown, handed in as it is, and changed on the web page.
- Did You Follow Your Plan, Before and After, and the teacher's marks on the pages and the writing.
- A notice on the phone when a bulletin is posted. The app asks every 30 seconds while Bulletins is open, as the web page does.
- Corrections on a returned quiz (Fix It): the app says to send fixes from the web page. No live quiz has used them.
- Answers, quizzes and reflections on feedback sent from the app to the live server. They have gone to `student-submit`'s own code on this Mac.
- An Apple Developer account, and a run on a real older iPhone.
