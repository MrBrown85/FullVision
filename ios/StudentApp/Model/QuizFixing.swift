import Foundation

/// One fix sent under Corrections (s/quiz-fix.ts): the question, the new answer, and What Went Wrong when there is any.
struct QuizFixing: Encodable, Equatable, Sendable {
  let question_id: String
  let answer: JSON
  let why: String?

  /// The web page's words when fixes did not go (s/quiz-fix.ts, refusalWords).
  static func words(_ refusal: Refusal, _ back: QuizBack?) -> String {
    switch refusal.code {
    case "too_many": return "FullVision is busy. Wait one minute, then choose Submit Corrections again."
    case "bad_answer":
      let number = back?.questions.first { $0.id == refusal.question }?.question.number
      return
        "Check your correction for Question \(number.map(String.init) ?? ""), then choose Submit Corrections again."
    case "not_fixable", "not_found": return "These answers cannot be corrected now. Ask your teacher."
    default:
      return
        "FullVision could not be reached. Your corrections are saved here. Check the internet connection, then choose Submit Corrections again."
    }
  }
}
