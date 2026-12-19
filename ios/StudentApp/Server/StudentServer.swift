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
  /// What is at one of those two's links.
  func file(_ url: URL) async throws(Refusal) -> Data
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

  /// The session is over, or its card or class can no longer open.
  var endsSession: Bool { ["signed_out", "not_found", "card_stopped", "card_expired", "closed"].contains(code) }
  /// The card itself won't open. A call that never arrived can be tried again.
  var stopsCard: Bool { ["not_found", "closed", "card_locked", "card_expired", "reprint", "card_stopped", "locked"].contains(code) }

  /// The student page's own words (s/student.ts, MESSAGES).
  var words: String {
    switch code {
    case "not_found": "That code didn’t work. Check the letters and numbers on your card."
    case "closed": "The student page is turned off for this class. Ask your teacher."
    case "card_locked": "This card is locked after too many wrong tries. Ask your teacher to unlock it."
    case "card_expired": "This card’s last day has passed. Ask your teacher for a new card."
    case "reprint": "This card needs to be printed again. Ask your teacher for a new card."
    case "card_stopped": "This card has been replaced. Ask your teacher for your new card."
    case "locked": "Too many tries. Wait 15 minutes and try again."
    case "signed_out": "You are signed out. Scan or type your card to open your page again."
    default: "Couldn’t reach FullVision. Check your internet and try again."
    }
  }
  /// The same for a page that was open: there, not_found is a class that is gone and not a mistyped code.
  var pageWords: String {
    code == "not_found" ? "Your page for this class can’t be opened any more. Ask your teacher." : words
  }
  var triesWords: String {
    switch triesLeft {
    case nil: ""
    case 1: " 1 try left. One more wrong try locks this card, and your teacher will need to unlock it."
    case let left?: " \(left) tries left."
    }
  }
}
