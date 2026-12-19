import Foundation
import FullVisionKit
import Observation
import StudentAPI

/// One card being opened: its code, then the check that it is the student's. Used to sign in, and by Add Another Card.
@MainActor @Observable
final class CardEntry {
  enum Step: Hashable { case check, giveBack }
  enum CheckBy: Hashable { case birthday, number }

  let adding: Bool
  /// The code as the student types it. Rewriting it while they type loses letters, so it is tidied on Continue.
  var typed = ""
  var steps: [Step] = []
  var by = CheckBy.birthday
  var birthday: Date?
  var number = ""
  private(set) var card: CardReply?
  private(set) var message: String?
  private(set) var busy = false
  private var code = ""

  init(adding: Bool) { self.adding = adding }

  var firstName: String { card?.student.first_name ?? "" }
  var byPassword: Bool { card?.check == "password" }
  var alsoPassword: Bool { card?.also_password == true }

  static func clean(_ text: String) -> String {
    String(text.uppercased().unicodeScalars.filter { ("A"..."Z").contains($0) || ("0"..."9").contains($0) })
  }
  /// As it is on the card: P3R8-WDK4.
  static func printed(_ code: String) -> String { code.prefix(4) + "-" + code.dropFirst(4) }
  /// A card's code from what the camera read: the card's address (fullvision.ca/s/#P3R8WDK4), or the code alone.
  static func scanned(_ text: String) -> String? {
    let part = text.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).last.map(String.init) ?? text
    let code = clean(part.removingPercentEncoding ?? part)
    return code.count == 8 ? code : nil
  }

  func cameraFailed() { message = "The camera didn’t open. Type the code on your card instead." }

  /// Whose card is this?
  func open(_ session: Session) async {
    let code = Self.clean(typed)
    guard !busy else { return }
    message = nil
    guard code.count == 8 else {
      message = Refusal(code: "not_found").words
      return
    }
    typed = Self.printed(code)
    busy = true
    defer { busy = false }
    do throws(Refusal) {
      card = try await session.server.card(code)
      self.code = code
      (birthday, number, by) = (nil, "", .birthday)
      steps = [.check]
    } catch {
      message = error.words
    }
  }

  /// Yes, That's Me. The code goes again with what the student gave.
  func confirm(_ session: Session) async {
    guard !busy else { return }
    message = nil
    guard let proof = proof(demo: session.demo != nil) else { return }
    busy = true
    defer { busy = false }
    do throws(Refusal) {
      let reply: VerifyReply
      if adding, let token = session.token {
        reply = try await session.server.addCard(code, proof, session: token)
      } else {
        reply = try await session.server.verify(code, proof)
      }
      await session.start(reply)
    } catch {
      if error.code == "wrong_identity" {
        message =
          (byPassword
            ? "That password doesn’t match. Check the password on your card."
            : "That doesn’t match. Check your birthday or student number.") + error.triesWords
      } else {
        message = error.words
        if error.stopsCard { steps = [] }
      }
    }
  }

  func giveBack() {
    message = nil
    steps = [.giveBack]
  }
  func startOver() {
    (steps, card, message, typed) = ([], nil, nil, "")
  }
  func clearMessage() { message = nil }

  /// What was given, or nil with what to do about it. Nothing is sent, so no try is used up. Demo Mode takes a bare Yes.
  private func proof(demo: Bool) -> Proof? {
    let text = number.trimmingCharacters(in: .whitespaces)
    if byPassword {
      if text.isEmpty { message = "Type the password printed on your card." }
      return text.isEmpty ? nil : Proof(password: text)
    }
    if by == .birthday, let birthday { return Proof(birthday: Day(birthday).iso) }
    if by == .number, !text.isEmpty {
      return Proof(studentNumber: text, password: alsoPassword && text.count <= 16 ? text : nil)
    }
    if demo { return Proof() }
    message = "Choose your birthday or type your student number."
    return nil
  }
}
