import Foundation
import StudentAPI

/// Quizzes for a real card: the list, a try, its answers saved and sent, what came back, Submit Corrections, and a question's
/// picture (supabase/functions/student-submit/quiz-routes.ts).
extension LiveServer {
  func quizList(_ me: SignedIn) async throws(Refusal) -> QuizListReply {
    try await ask("quiz-list", ClassRequest(session: me.token, enrollment_id: me.enrollment))
  }
  func quiz(_ id: String, newTry: Bool, _ me: SignedIn) async throws(Refusal) -> QuizReply {
    try await ask(
      "quiz",
      QuizRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: id, new_try: newTry ? true : nil))
  }
  func quizSave(_ id: String, question: String, _ answer: JSON?, version: Int?, _ me: SignedIn) async throws(Refusal)
    -> QuizSaveReply
  {
    try await ask(
      "quiz-save",
      QuizSaving(
        session: me.token, enrollment_id: me.enrollment, assessment_id: id, question_id: question, answer: answer,
        version: version))
  }
  func quizFix(_ id: String, _ fixes: [QuizFixing], _ me: SignedIn) async throws(Refusal) {
    let _: QuizFixReply = try await ask(
      "quiz-fix", QuizFixes(session: me.token, enrollment_id: me.enrollment, assessment_id: id, fixes: fixes))
  }
  struct QuizFixes: Encodable {
    let session: String
    let enrollment_id: String
    let assessment_id: String
    let fixes: [QuizFixing]
  }
  func quizSend(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizSendReply {
    try await ask("quiz-send", request(of: id, me))
  }
  func quizResult(_ id: String, _ me: SignedIn) async throws(Refusal) -> QuizResultReply {
    try await ask("quiz-result", request(of: id, me))
  }
  func quizPicture(_ id: String, quiz: String, _ me: SignedIn) async throws(Refusal) -> (URL, String) {
    let reply: QuizPictureReply = try await ask(
      "quiz-picture",
      QuizPictureRequest(session: me.token, enrollment_id: me.enrollment, assessment_id: quiz, picture_id: id))
    guard let url = URL(string: reply.url) else { throw Refusal() }
    return (url, reply.description ?? "")
  }

  /// quiz-save's body as the contract has it: the answer goes as null to clear it.
  struct QuizSaving: Encodable {
    let session: String
    let enrollment_id: String
    let assessment_id: String
    let question_id: String
    let answer: JSON?
    let version: Int?
    func encode(to encoder: Encoder) throws {
      var c = encoder.container(keyedBy: CodingKeys.self)
      try c.encode(session, forKey: .session)
      try c.encode(enrollment_id, forKey: .enrollment_id)
      try c.encode(assessment_id, forKey: .assessment_id)
      try c.encode(question_id, forKey: .question_id)
      try c.encode(answer, forKey: .answer)
      try c.encodeIfPresent(version, forKey: .version)
    }
    enum CodingKeys: CodingKey { case session, enrollment_id, assessment_id, question_id, answer, version }
  }
}
