import Foundation
import StudentAPI

/// Demo Mode's two classes: the web page's own sample, as the server would send it. tests/ios-demo-class.test.js makes
/// demo.json and holds it to the web's. Science 8's also has bulletins and
/// reflections and says what each piece takes. The file is as of one day, so its dates are moved to today.
enum DemoClass {
  enum Grading: String, CaseIterable, Identifiable {
    case proficiency, both
    var id: Self { self }
    var label: String { self == .proficiency ? "Proficiency" : "Letter and Proficiency" }
  }

  private struct File: Decodable {
    let madeOn: String
    let proficiency: [PageReply]
    let both: [PageReply]
    let handIn: Sample
    let revise: Sample
    let bulletins: BulletinsReply
    let reflect: Reflect
    let quiz: Quiz
    let recording: [String: RecPreset]
    /// Work to Revise's pages: How Vaccines Work, its revision back, is on them too.
    let revisePages: Pages
    struct Pages: Decodable { let proficiency: [PageReply], both: [PageReply] }
    let markup: [String: [Marked]]
  }
  /// A sample page with the marks given on it.
  struct Marked: Decodable {
    let image: String
    let marks: PageMarks?
  }

  /// The marks given on each piece's sample pages, by piece.
  static func markup(today: Day = .today) throws -> [String: [Marked]] { try read(today).markup }
  /// The web's recording presets (#demo-card-rec-<preset>): the recording, its feedback, and for a returned one Science
  /// 8's page with its grade.
  struct RecPreset: Decodable {
    let rec: RecReply
    let feedback: RecFeedbackReply
    let page: Pages?
    struct Pages: Decodable { let both: PageReply, proficiency: PageReply }
  }
  /// Which sample recording The Conscription Crisis has, chosen in Settings.
  enum RecSample: String, CaseIterable, Identifiable, Sendable {
    case none, partner, sent, returned, revise, group
    var id: Self { self }
    var label: String {
      switch self {
      case .none: "Not Started"
      case .partner: "With a Partner"
      case .sent: "Sent"
      case .returned: "Returned"
      case .revise: "Returned for Revision"
      case .group: "Group of Eight"
      }
    }
  }
  /// The sample quiz: its piece, how many tries, its questions with no key, and its picture's description.
  struct Quiz: Decodable {
    let aid: String
    let tries: Int
    let questions: [QuizQuestion]
    let picture: Words
    struct Words: Decodable { let description: String }
  }
  /// Reflect's list, and the questions of each that is open, in the list's order.
  struct Reflect: Decodable {
    let list: ReflectionsReply
    let open: [ReflectionReply]
  }
  /// What Science 8 takes, and what its teacher wants revised.
  struct Sample: Decodable {
    let work: WorkReply
    let feedback: FeedbackReply
  }

  static func replies(
    _ grading: Grading, recording: RecSample = .none, revising: Bool = false, today: Day = .today
  ) throws -> [PageReply] {
    let file = try read(today)
    let pages = revising ? (file.revisePages.both, file.revisePages.proficiency) : (file.both, file.proficiency)
    var all = grading == .both ? pages.0 : pages.1
    if let page = file.recording[recording.rawValue]?.page {
      all[0] = grading == .both ? page.both : page.proficiency
    }
    return all
  }
  static func recording(_ sample: RecSample, today: Day = .today) throws -> RecPreset? {
    try read(today).recording[sample.rawValue]
  }
  static func sample(revising: Bool, today: Day = .today) throws -> Sample {
    let file = try read(today)
    return revising ? file.revise : file.handIn
  }

  static func bulletins(today: Day = .today) throws -> BulletinsReply { try read(today).bulletins }

  static func reflect(today: Day = .today) throws -> Reflect { try read(today).reflect }
  static func quiz(today: Day = .today) throws -> Quiz { try read(today).quiz }

  /// Read once a day: the file is large, and Demo Mode asks it often.
  nonisolated(unsafe) private static var kept: (Day, File)?
  private static let keeping = NSLock()

  private static func read(_ today: Day) throws -> File {
    keeping.lock()
    defer { keeping.unlock() }
    if let kept, kept.0 == today { return kept.1 }
    let file = try readFile(today)
    kept = (today, file)
    return file
  }

  private static func readFile(_ today: Day) throws -> File {
    guard let url = Bundle.main.url(forResource: "demo", withExtension: "json") else {
      throw CocoaError(.fileNoSuchFile)
    }
    let text = try String(contentsOf: url, encoding: .utf8)
    let file = try JSONDecoder().decode(File.self, from: Data(text.utf8))
    guard let madeOn = Day(file.madeOn) else { throw CocoaError(.fileReadCorruptFile) }
    return try JSONDecoder().decode(File.self, from: Data(move(text, by: today.days(from: madeOn)).utf8))
  }

  static func pages(_ grading: Grading, revising: Bool = false, today: Day = .today) throws -> [ClassPage] {
    let sample = try sample(revising: revising, today: today)
    return try replies(grading, revising: revising, today: today).map {
      ClassPage(reply: $0, today: today, work: sample.work, feedback: sample.feedback)
    }
  }

  /// Every date in the text, moved by so many days.
  static func move(_ text: String, by days: Int) -> String {
    guard days != 0 else { return text }
    return text.replacing(/"(\d{4}-\d{2}-\d{2})/) { match in
      "\"" + (Day(String(match.1))?.adding(days).iso ?? String(match.1))
    }
  }
}
