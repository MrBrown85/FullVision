import Foundation
import StudentAPI

/// What the app may ask, and the one place it is asked: student-submit for a real card, the device for Demo Mode.
/// Every screen is the same code for both.
protocol StudentServer: Sendable {
  func card(_ code: String) async throws(Refusal) -> CardReply
  func verify(_ code: String, _ proof: Proof) async throws(Refusal) -> VerifyReply
  func addCard(_ code: String, _ proof: Proof, session: String) async throws(Refusal) -> VerifyReply
  func page(_ signedIn: SignedIn) async throws(Refusal) -> PageReply
  func seen(_ ids: [String], _ signedIn: SignedIn) async throws(Refusal)
  func done(session: String) async throws(Refusal)
  /// A PDF handout's pages in order, each a picture.
  func handoutPages(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> [URL]
  /// The PDF those pages were made from, or nil when none was kept.
  func handoutOriginal(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> URL?
  /// A handout that is a web page, a text file or a book: what it is, and a link to it.
  func handoutFile(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> HandoutFileReply
  /// What is at a link the server gave.
  func file(_ url: URL) async throws(Refusal) -> Data

  func bulletins(_ signedIn: SignedIn) async throws(Refusal) -> BulletinsReply
  func sawBulletins(_ ids: [String], _ signedIn: SignedIn) async throws(Refusal)
  /// Chooses a reaction, or takes it back with nil. Answers where it stands.
  func react(_ word: String?, to bulletin: String, _ signedIn: SignedIn) async throws(Refusal) -> String?
  /// A bulletin's photo or PDF, its pages in order.
  func bulletinPages(_ file: String, _ signedIn: SignedIn) async throws(Refusal) -> [URL]

  func reflections(_ signedIn: SignedIn) async throws(Refusal) -> ReflectionsReply
  func reflection(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> ReflectionReply
  /// Sends the answers, once. Answers when they went in.
  func answer(_ id: String, _ answers: [String: Answer], _ signedIn: SignedIn) async throws(Refusal) -> String?

  /// Which pieces are quizzes, and how each stands.
  func quizList(_ signedIn: SignedIn) async throws(Refusal) -> QuizListReply
  /// The try: the first open starts one; Try Again asks for a new one.
  func quiz(_ id: String, newTry: Bool, _ signedIn: SignedIn) async throws(Refusal) -> QuizReply
  /// One answer saved; nil clears it.
  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ signedIn: SignedIn)
    async throws(Refusal)
    -> QuizSaveReply
  func quizSend(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> QuizSendReply
  func quizResult(_ id: String, _ signedIn: SignedIn) async throws(Refusal) -> QuizResultReply
  /// Submit Corrections, once, under Corrections.
  func quizFix(_ id: String, _ fixes: [QuizFixing], _ signedIn: SignedIn) async throws(Refusal)
  /// A question's picture: a link to it, and its description.
  func quizPicture(_ id: String, quiz: String, _ signedIn: SignedIn) async throws(Refusal) -> (URL, String)

  /// What each piece takes, and what is in.
  func work(_ signedIn: SignedIn) async throws(Refusal) -> WorkReply
  /// What the teacher wants revised.
  func feedback(_ signedIn: SignedIn) async throws(Refusal) -> FeedbackReply
  /// The pieces the student's group does One per Group: counts only.
  func groupWork(_ signedIn: SignedIn) async throws(Refusal) -> GroupWorkReply
  /// The student's own group on a piece (Work Together), after the change asked for.
  func team(_ piece: String, _ change: TeamChange, _ signedIn: SignedIn) async throws(Refusal) -> Team
  /// Each piece taking a recording or a link, and how it stands.
  func recList(_ signedIn: SignedIn) async throws(Refusal) -> RecListReply
  /// One piece's recording: its parts in order, and where it stands.
  func rec(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> RecReply
  /// A part, started: the server answers where to put its file.
  func recPartStart(_ piece: String, _ part: NewPart, _ signedIn: SignedIn) async throws(Refusal) -> RecPartStartReply
  /// Puts one part's sound file at the link it was given.
  func putAudio(_ file: URL, mime: String, at url: URL) async throws(Refusal)
  /// The part's file is up: the server checks it and answers the part, ready.
  func recPartFinish(_ part: String, _ signedIn: SignedIn) async throws(Refusal) -> RecPart
  /// A part renamed, or what of it is kept changed.
  func recPartUpdate(_ part: String, _ patch: RecPatch, _ signedIn: SignedIn) async throws(Refusal) -> RecPart
  func recPartDelete(_ part: String, _ signedIn: SignedIn) async throws(Refusal)
  /// A take kept on the server as it is recorded (take-routes.ts): begun, replacing an older one only when named.
  func takeStart(_ take: TakeBegun, _ signedIn: SignedIn) async throws(Refusal) -> TakeInfo
  /// Upload links for pieces `from` on, the lengths of pieces sent, and which of those asked about landed.
  func takeLinks(_ asking: TakeAsk, _ signedIn: SignedIn) async throws(Refusal) -> TakeLinksReply
  /// Puts one piece's bytes at its one-time link. Put twice, it is there already: that is the same piece.
  func putPiece(_ data: Data, at url: URL) async throws(Refusal)
  /// The student's unfinished takes of a piece.
  func takeList(_ piece: String, device: String, _ signedIn: SignedIn) async throws(Refusal) -> [TakeInfo]
  /// Download links for the pieces that landed, from `from`, 200 at a time.
  func takeRead(_ take: String, from: Int, device: String, _ signedIn: SignedIn) async throws(Refusal) -> TakeReadReply
  func takeDrop(_ take: String, _ signedIn: SignedIn) async throws(Refusal)
  /// Where each part's file can be played from, for a minute, by part.
  func recLinks(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> [String: URL]
  /// Sends the recording, with its transcript when the student chose to. The same request again is the same send.
  func recSend(_ piece: String, request: String, transcript: RecTranscriptSent?, _ signedIn: SignedIn)
    async throws(Refusal)
  /// Moves a part before another, or last; answers the new order.
  func recPartMove(_ part: String, before: String?, _ signedIn: SignedIn) async throws(Refusal) -> [String]
  /// Splits a part at a moment of its file into two.
  func recPartSplit(_ part: String, at: Int, request: String, _ signedIn: SignedIn) async throws(Refusal)
    -> RecSplitReply
  /// A returned recording's comments at their moments, and its criteria.
  func recFeedback(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> RecFeedbackReply
  func recUnsend(_ piece: String, _ signedIn: SignedIn) async throws(Refusal)
  /// Sends a link as the work.
  func recLink(_ piece: String, url: String, request: String, _ signedIn: SignedIn) async throws(Refusal)
  /// A reflection on a returned piece's feedback (Reflect on Feedback). Answers what the server kept of it.
  func reflect(_ piece: String, _ sent: ReflectionSent, _ signedIn: SignedIn) async throws(Refusal) -> Reflection
  /// Whether the teacher's answer makes sense now, with one more question when it does not.
  func reply(_ piece: String, _ sent: ReplySent, _ signedIn: SignedIn) async throws(Refusal) -> Reflection
  /// The teacher's answers on these pieces were read, so they stop counting as new.
  func answerSeen(_ pieces: [String], _ signedIn: SignedIn) async throws(Refusal)
  /// Starts a hand-in, or asks for the same one again. A draft handed in with no pages is in at once.
  func start(_ sending: Sending, _ signedIn: SignedIn) async throws(Refusal) -> StartReply
  /// Puts one JPEG at the link it was given. "refused": the link would not take it.
  func put(_ jpeg: Data, at url: URL) async throws(Refusal)
  /// A file handed in as it is: a PowerPoint, Excel, Keynote or Numbers file (file-start, put, file-finish).
  func fileStart(_ file: AloneStart, _ signedIn: SignedIn) async throws(Refusal) -> FileStartReply
  func putFile(_ data: Data, type: String, at url: URL) async throws(Refusal)
  func fileFinish(_ submission: String, _ signedIn: SignedIn) async throws(Refusal) -> FileFinishReply
  /// The Word file a hand-in's writing came from, kept for the teacher to download (original-start, -finish).
  func keepOriginal(_ docx: Data, with submission: String, _ signedIn: SignedIn) async throws(Refusal)
  func finish(_ way: Way, _ submission: String, files: [String], _ signedIn: SignedIn) async throws(Refusal)
    -> FinishReply
  func unsend(_ piece: String, revision: Bool, _ signedIn: SignedIn) async throws(Refusal)
  /// The student's own pages of one piece, every version's.
  func ownPages(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> [WorkFile]
  /// A piece done One per Group: every member's pages, each send in turn; the student's own are `mine`.
  func groupPages(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> [WorkFile]
  /// The marks the teacher gave on the student's pages of a piece, by page, once it came back.
  func markup(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> MarkupReply
  func writing(_ piece: String, _ signedIn: SignedIn) async throws(Refusal) -> WritingReply
  /// Saves the draft over the one it was changed from, and answers where it stands now.
  func save(_ body: WireWritingBody, over rev: Int, for piece: String, _ signedIn: SignedIn) async throws(Refusal)
    -> Int
}

/// What Work Together asks: only to look, or a change. Nobody is put in a group but by their own act.
enum TeamChange: Equatable, Sendable { case look, start, join(String), leave, remove(String) }

/// Why work goes in: for the first time, in place of what is in, or because the teacher asked for it again.
enum Way: String, Codable { case new, replace, revision }

/// One hand-in, as it is asked for.
struct Sending {
  var way: Way
  var piece: String
  /// The same on every try, so a try whose answer was lost is never a second hand-in.
  var request: String
  var pages: [SendPage]
  var note: String?
  /// The draft to hand in with it.
  var draft: Int?
  /// Did You Do It?, on Your Plan From Last Time: yes, partly or no. Never with a revision.
  var followed: String?
}

/// What the student gave to show the card is theirs.
struct Proof: Equatable {
  var birthday: String?
  var studentNumber: String?
  var password: String?
}

/// All the device keeps: the session's token and the class it opens. No name, code, birthday or grade.
struct SignedIn: Codable, Equatable {
  var token: String
  var enrollment: String
}

/// Why the server said no, or "network" when no answer came that this app can read.
struct Refusal: Error, Equatable {
  var code = "network"
  var triesLeft: Int?
  var closedOn: String?
  var wait: Int?
  var room: Int?
  var missing: [String]?
  var draft: Draft?
  var opensOn: String?
  /// The question whose answer was not taken.
  var question: String?
  /// After take_exists: the older take, to name to replace it.
  var take: String?

  /// The session is over, or its card or class can no longer open.
  var endsSession: Bool { ["signed_out", "not_found", "card_stopped", "card_expired", "closed"].contains(code) }
  /// The card itself won't open. A call that never arrived can be tried again.
  var stopsCard: Bool {
    ["not_found", "closed", "card_locked", "card_expired", "reprint", "card_stopped", "locked"].contains(code)
  }

  /// The student page's own words (s/student.ts, MESSAGES).
  var words: String {
    switch code {
    case "not_found": "This code was not recognized. Check the letters and numbers on your card."
    case "closed": "The student page is turned off for this class. Ask your teacher."
    case "card_locked": "This card is locked after too many incorrect attempts. Ask your teacher to unlock it."
    case "card_expired": "This card has expired. Ask your teacher for a new card."
    case "reprint": "This card needs to be printed again. Ask your teacher for a new card."
    case "card_stopped": "This card has been replaced. Ask your teacher for your new card."
    case "locked": "Too many attempts. Wait 15 minutes and try again."
    case "signed_out": "You are signed out. Scan or type your card to open your page again."
    default: "FullVision could not be reached. Check the internet connection and try again."
    }
  }
  /// The same for a page that was open: there, not_found is a class that is gone and not a mistyped code.
  var pageWords: String {
    code == "not_found" ? "Your page for this class is no longer available. Ask your teacher." : words
  }
  /// The same for handing in, where not_found is one piece, and not the class (s/send.ts).
  var handInWords: String {
    switch code {
    case "not_found": "This assignment cannot accept work now. Ask your teacher."
    case "bad_request", "bad_writing": "The work was not handed in. Try again later, or ask your teacher."
    case "send_off": "Handing in work is turned off for this class."
    case "not_taking_work": "This assignment is not accepting work."
    case "kind_off": "Your teacher changed how this assignment is handed in. Choose another way below."
    case "already_sent": "Your work for this assignment is already handed in."
    case "nothing_sent": "There is no work to replace. Go back and hand in your work."
    case "cannot_change": "Your teacher added this work, so it cannot be changed here. Ask your teacher."
    case "grading_started": "Grading has started. Ask your teacher."
    case "class_full": "The class has no space for more photos. Ask your teacher."
    case "no_revision":
      "A revision of this assignment is not requested now. Ask your teacher if you are unsure."
    case "request_changed": "Your teacher changed what to fix. Read it again, then hand in your revision."
    case "work_closed":
      (Day(closedOn).map { "This assignment closed \($0.short)." } ?? "This assignment is closed.")
        + " Hand it in on paper."
    case "too_many_pages":
      switch room ?? 0 {
      case ...0: "No more pages fit with the pages your teacher added. Ask your teacher."
      case 1: "Only 1 page fits with the pages your teacher added. Remove some, then hand in again."
      case let room: "Only \(room) pages fit with the pages your teacher added. Remove some, then hand in again."
      }
    case "too_many": waitWords
    case "bad_file": "One of the pages could not be sent. Check the pages, then hand in again."
    case "draft_changed": "Your writing was changed on another device. Check it, then hand in again."
    case "no_writing": "The writing is empty. Add text, then hand it in."
    // A file handed in as it is (s/send-kept.ts).
    case "not_kept": "This file could not be handed in. Choose another file, or save it as a PDF and choose the PDF."
    case "one_at_a_time": "Another file is still uploading. Try again when it finishes."
    case "student_full": "There is no space for more files. Tell your teacher."
    default: words
    }
  }
  /// The same for Reflect, where a refusal is about one reflection, and not the class (s/app.ts, formMessage).
  func reflectWords(sending: Bool) -> String {
    switch code {
    case "already_sent": "Your answers to these questions are already submitted."
    case "not_found": "These questions are no longer open. Ask your teacher."
    case "bad_request": "The answers were not submitted. Try again later, or ask your teacher."
    case "closed": "These questions are closed now. Ask your teacher if you still need to answer."
    case "not_open_yet":
      Day(opensOn).map { "These questions open on \($0.withWeekday)." } ?? "These questions are not open yet."
    case "invalid": "Part of your answer could not be saved. Check your answers and try again."
    case "empty": "Answer at least one question before you submit."
    case "too_many": waitWords
    case "card_locked": words
    default: words + (sending ? " Your answers are still here." : "")
    }
  }
  private var waitWords: String {
    let minutes = max(1, ((wait ?? 60) + 59) / 60)
    return "The hourly limit has been reached. Try again in \(minutes) \(minutes == 1 ? "minute" : "minutes")."
  }
  var triesWords: String {
    switch triesLeft {
    case nil: ""
    case 1: " 1 try left. Another incorrect attempt locks this card, and your teacher must unlock it."
    case let left?: " \(left) tries left."
    }
  }
}

/// A part recorded on this device, before it is uploaded: how long, its loudness for the waveform, and its file's kind.
/// Upload links asked for a take: names for pieces `from` on (`count`, at most 60), and the lengths of pieces sent,
/// [[piece, ms], ...].
struct TakeAsk: Equatable, Sendable {
  let take: String, from: Int, count: Int, ms: [[Int]], device: String
}

/// A take begun on this phone: its own id, the piece, and this device's id.
struct TakeBegun: Equatable, Sendable {
  let id: String, piece: String, mime: String, device: String
  /// After take_exists: the older take this one takes the place of.
  var replacing: String?
}

struct NewPart: Equatable, Sendable {
  var name: String?
  let ms: Int, peaks: [Double], mime: String, bytes: Int
  /// The same id again is the same part, so a start asked twice makes one.
  let request: String
}
