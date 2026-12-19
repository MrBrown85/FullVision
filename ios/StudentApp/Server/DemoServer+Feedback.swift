import Foundation
import StudentAPI

/// Demo Mode's Reflect on Feedback, kept on the device and never sent, by the rules the web page's stand-in keeps
/// (s/feedback.ts, demoReflect and demoReply): only on a piece that came back, and only until the teacher answers it;
/// Does It Make Sense Now? only once answered, and one more question once.
extension DemoServer {
  func reflect(_ piece: String, _ sent: ReflectionSent, _ signedIn: SignedIn) throws(Refusal) -> Reflection {
    let page = try samples().first { $0.student.enrollment_id == signedIn.enrollment }
    guard let piece = page?.assessments.first(where: { $0.id == piece }) else { throw Refusal(code: "not_found") }
    guard piece.returned_at != nil else { throw Refusal(code: "not_returned") }
    let had = try feedback(signedIn).assessments.first { $0.id == piece.id }?.reflection
    guard had?.answer == nil, had?.answered_at == nil else { throw Refusal(code: "already_answered") }
    let yes = sent.makes_sense == .yes
    let kept = Reflection(
      makes_sense: sent.makes_sense.rawValue, question: yes ? nil : sent.question, plan: yes ? sent.plan : nil,
      went_well: yes ? sent.went_well : nil, sent_at: Date().formatted(.iso8601))
    reflected[piece.id] = kept
    return kept
  }

  func reply(_ piece: String, _ sent: ReplySent, _ signedIn: SignedIn) throws(Refusal) -> Reflection {
    guard var had = try feedback(signedIn).assessments.first(where: { $0.id == piece })?.reflection else {
      throw Refusal(code: "not_found")
    }
    guard had.answer != nil else { throw Refusal(code: "not_answered") }
    guard had.follow_up == nil else { throw Refusal(code: "already_asked") }
    had.sense_now = sent.sense_now.rawValue
    if sent.sense_now == .not_sure { had.follow_up = sent.follow_up }
    reflected[piece] = had
    return had
  }

  func answerSeen(_ pieces: [String], _ signedIn: SignedIn) {}
}
