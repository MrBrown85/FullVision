import Foundation
import Observation
import StudentAPI

/// Reflect on Feedback on one returned piece, by the web page's rules (s/reflect.ts). Does the Feedback Make Sense? Yes
/// leads to What Will You Do Next Time? and What Went Well?; Not Sure to a question for the teacher. Once sent it shows
/// what was sent, and the teacher's answer when it comes, with Does It Make Sense Now? (Yes, or Still Not Sure and one
/// more question). What is typed stays on this screen only, as on the web page.
@MainActor @Observable
final class Reflecting {
  enum Sense: Equatable { case yes, notSure }
  enum Step: Equatable { case form, sent, answer }
  enum Box: CaseIterable { case plan, went, question, follow }

  /// Each box takes 1,000 characters, as the server counts them.
  static let limit = 1000
  /// The sentence starters over each box: what each puts in it (s/reflect.ts, STARTERS).
  static let starters: [Box: [String]] = [
    .plan: ["Next time I’ll ", "I’ll practise ", "Before I start, I’ll "],
    .went: ["I’m proud of ", "I got better at "],
    .question: ["What does ", "Can you show me an example of ", "I don’t know how to "],
  ]
  /// What a starter's button says: its words and an ellipsis ("What does … mean?" for the first question).
  static func label(_ starter: String) -> String {
    starter == "What does " ? "What does … mean?" : starter.trimmingCharacters(in: .whitespaces) + "…"
  }

  let piece: String
  private let session: Session
  var sense: Sense? { didSet { message = "" } }
  var words: [Box: String] = [:]
  /// Still Not Sure was chosen: the box for one more question shows.
  var asking = false
  private(set) var busy = false
  private(set) var message = ""

  init(piece: String, session: Session) {
    (self.piece, self.session) = (piece, session)
  }

  var kept: Reflection? { session.page?.piece(piece)?.reflection }
  var step: Step {
    guard let kept else { return .form }
    return kept.answer != nil || kept.follow_up_answer != nil ? .answer : .sent
  }
  /// What the button under the feedback says.
  static func buttonTitle(_ kept: Reflection?) -> String {
    guard let kept else { return "Reflect on Feedback" }
    return kept.answer != nil || kept.follow_up_answer != nil ? "View Teacher Response" : "View Reflection"
  }

  func text(_ box: Box) -> String { words[box] ?? "" }
  func set(_ box: Box, _ text: String) {
    words[box] = text.fitting(Self.limit)
    message = ""
  }
  /// A starter goes on the end of what is there, after a space.
  func start(_ box: Box, with starter: String) {
    let had = text(box)
    set(box, (had.isEmpty || had.last?.isWhitespace == true ? had : had + " ") + starter)
  }
  /// Something typed has not been sent.
  var isTyped: Bool {
    busy || (step == .form ? [.plan, .went, .question] : [.follow]).contains { !said($0).isEmpty }
  }
  private func said(_ box: Box) -> String { text(box).trimmingCharacters(in: .whitespacesAndNewlines) }

  var ready: Bool {
    switch step {
    case .form: sense == .yes ? !said(.plan).isEmpty : sense == .notSure && !said(.question).isEmpty
    default: asking && !said(.follow).isEmpty
    }
  }

  func send() async {
    guard step == .form, ready, !busy, let sense else { return }
    let sent =
      sense == .yes
      ? ReflectionSent(makes_sense: .yes, plan: said(.plan), went_well: said(.went).isEmpty ? nil : said(.went))
      : ReflectionSent(makes_sense: .not_sure, question: said(.question))
    await go { server, me throws(Refusal) in try await server.reflect(self.piece, sent, me) }
  }

  /// Does It Make Sense Now? Yes goes at once; Still Not Sure goes with one more question.
  func reply(_ sense: Sense) async {
    guard step == .answer, !busy, kept?.sense_now == nil else { return }
    if sense == .notSure, said(.follow).isEmpty { return }
    let sent = sense == .yes ? ReplySent(sense_now: .yes) : ReplySent(sense_now: .not_sure, follow_up: said(.follow))
    await go { server, me throws(Refusal) in try await server.reply(self.piece, sent, me) }
    if message.isEmpty { (asking, words[.follow]) = (false, nil) }
  }

  /// The teacher's answer was read: once, quietly. A failed ask is tried the next time it is opened.
  func sawAnswer() {
    guard step == .answer, kept?.answer_new == true, let me = session.signedIn else { return }
    let (server, piece, session) = (session.server, piece, session)
    Task {
      guard (try? await server.answerSeen([piece], me)) != nil else { return }
      session.change(for: me) { $0.feedback = $0.feedback?.with(piece) { $0.answer_new = false } }
    }
  }

  private func go(_ ask: @escaping (any StudentServer, SignedIn) async throws(Refusal) -> Reflection) async {
    guard let me = session.signedIn else { return }
    busy = true
    message = ""
    defer { busy = false }
    do throws(Refusal) {
      let got = try await ask(session.server, me)
      session.change(for: me) { isIn in
        isIn.feedback = isIn.feedback?.with(piece) { $0 = $0.taking(got) }
        // A new plan goes on the next piece at once, as the server's next answer will have it.
        if let plan = got.plan, got.makes_sense == "yes" {
          isIn.feedback?.last_plan = LastPlan(assessment_id: piece, plan: plan, sent_at: got.sent_at)
        }
      }
    } catch {
      // The teacher answered meanwhile: the page is read again, and shows the answer.
      if error.code == "already_answered" { await session.lookAgain(force: true) } else { message = Self.words(error) }
    }
  }

  static func words(_ refusal: Refusal) -> String {
    switch refusal.code {
    case "reflect_off": "Reflect on Feedback is turned off for this class."
    case "not_returned", "not_found": "This assignment does not accept a reflection now."
    case "already_asked": "You have already submitted a question. Your teacher will answer it here."
    case "too_many": "Too many attempts. Wait a few minutes, then try again."
    default: "FullVision could not be reached. Check the internet connection and try again."
    }
  }
}

extension FeedbackReply {
  /// The reply with one piece's reflection changed; a piece it did not list is added.
  func with(_ piece: String, _ edit: (inout Reflection) -> Void) -> FeedbackReply {
    var reply = self
    let at =
      reply.assessments.firstIndex { $0.id == piece }
      ?? {
        reply.assessments.append(PieceFeedback(id: piece))
        return reply.assessments.count - 1
      }()
    var kept = reply.assessments[at].reflection ?? Reflection()
    edit(&kept)
    reply.assessments[at].reflection = kept
    return reply
  }
}

extension Reflection {
  /// What the server answered put over what was there: it answers only the parts the change touched.
  func taking(_ got: Reflection) -> Reflection {
    var out = self
    out.makes_sense = got.makes_sense ?? makes_sense
    out.question = got.question ?? question
    out.plan = got.plan ?? plan
    out.went_well = got.went_well ?? went_well
    out.sent_at = got.sent_at ?? sent_at
    out.answer = got.answer ?? answer
    out.sense_now = got.sense_now ?? sense_now
    out.follow_up = got.follow_up ?? follow_up
    out.follow_up_answer = got.follow_up_answer ?? follow_up_answer
    return out
  }
}

extension Session {
  /// Reflect on Feedback as the student left it, by sign-in, class and piece: going back to read the feedback again
  /// keeps what was typed. Another sign-in, even on the same phone, starts with nothing.
  func reflecting(_ piece: String) -> Reflecting {
    let key = [signedIn?.token ?? "", signedIn?.enrollment ?? "", piece].joined(separator: "/")
    if let kept = typedReflections[key] { return kept }
    let made = Reflecting(piece: piece, session: self)
    typedReflections[key] = made
    return made
  }
}
