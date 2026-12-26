import TeacherKit

/// What a page last showed, for its next visit to start from until this visit's own answer comes and takes its place.
/// One class for each kind of answer, and nothing once the engine is another: a teacher who signs in after another, or a
/// Demo Mode started again, starts with none.
@MainActor
final class LastAnswers {
  private var answers: [ObjectIdentifier: (classId: Door.ClassId, answer: Any)] = [:]

  func last<Answer>(_ kind: Answer.Type, in classId: Door.ClassId) -> Answer? {
    guard let kept = answers[ObjectIdentifier(kind)], kept.classId == classId else { return nil }
    return kept.answer as? Answer
  }

  func keep<Answer>(_ answer: Answer, in classId: Door.ClassId) {
    answers[ObjectIdentifier(Answer.self)] = (classId, answer)
  }

  func empty() { answers = [:] }
}
