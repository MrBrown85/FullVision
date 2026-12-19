import Foundation
import StudentAPI

/// Demo Mode's two classes: the web page's own sample, as the server would send it. tests/ios-demo-class.test.js makes
/// demo.json and holds it to the web's. The file is as of one day, so its dates are moved to today.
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
  }

  static func replies(_ grading: Grading, today: Day = .today) throws -> [PageReply] {
    guard let url = Bundle.main.url(forResource: "demo", withExtension: "json") else { throw CocoaError(.fileNoSuchFile) }
    let text = try String(contentsOf: url, encoding: .utf8)
    let file = try JSONDecoder().decode(File.self, from: Data(text.utf8))
    guard let madeOn = Day(file.madeOn) else { throw CocoaError(.fileReadCorruptFile) }
    let moved = try JSONDecoder().decode(File.self, from: Data(move(text, by: today.days(from: madeOn)).utf8))
    return grading == .both ? moved.both : moved.proficiency
  }

  static func pages(_ grading: Grading, today: Day = .today) throws -> [ClassPage] {
    try replies(grading, today: today).map { ClassPage(reply: $0, today: today) }
  }

  /// Every date in the text, moved by so many days.
  static func move(_ text: String, by days: Int) -> String {
    guard days != 0 else { return text }
    return text.replacing(/"(\d{4}-\d{2}-\d{2})/) { match in
      "\"" + (Day(String(match.1))?.adding(days).iso ?? String(match.1))
    }
  }
}
