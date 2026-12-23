import Foundation
import StudentAPI

/// Reflect on Feedback for a real card: `reflect`, `reply` and `answer-seen`
/// (supabase/functions/student-submit/feedback-routes.ts).
extension LiveServer {
  func reflect(_ piece: String, _ sent: ReflectionSent, _ me: SignedIn) async throws(Refusal) -> Reflection {
    let request = ReflectRequest(
      session: me.token, enrollment_id: me.enrollment, assessment_id: piece, reflection: sent)
    let reply: ReflectReply = try await ask("reflect", request)
    guard let kept = reply.reflection else { throw Refusal() }
    return kept
  }
  func reply(_ piece: String, _ sent: ReplySent, _ me: SignedIn) async throws(Refusal) -> Reflection {
    let request = ReplyRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: piece, reply: sent)
    let reply: ReflectReply = try await ask("reply", request)
    guard let kept = reply.reflection else { throw Refusal() }
    return kept
  }
  func answerSeen(_ pieces: [String], _ me: SignedIn) async throws(Refusal) {
    let request = AnswerSeenRequest(session: me.token, enrollment_id: me.enrollment, assessment_ids: pieces)
    let _: AnswerSeenReply = try await ask("answer-seen", request)
  }
}
