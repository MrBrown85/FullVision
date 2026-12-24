import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A student's page in Demo Mode's class.
extension PageInWindow {
  static let studentClass = Door.ClassId(rawValue: "sci8")

  /// The first student by last name is open, or the one at `at`. It opens on Work, which has the least to read: every
  /// look at the Overview goes through a year of work. Nil is the tab last opened.
  static func student(
    _ mac: OneMac, setUp: String? = nil, at: Int = 0, tab: Rules.StudentTabId? = .work
  ) async throws -> PageInWindow {
    let desk = try await demoDesk(mac, setUp: setUp)
    if let tab { try await desk.door.keepLastTab(tab.rawValue) }
    let page = PageInWindow(desk, at: .student(try await students(desk)[at].id))
    try await page.studentShown()
    return page
  }

  static func students(_ desk: Desk) async throws -> [Door.Student] {
    try await desk.door.readStudents(studentClass, order: .lastName)
  }

  static func studentSays(_ desk: Desk, of id: Door.StudentId) async throws -> Rules.StudentPageShown {
    let link = Rules.StudentPageLink(tab: "", observation: "", hadWork: false)
    return try #require(
      try await desk.door.rules.readStudentPage(desk.classId ?? studentClass, studentId: id, link: link).shown)
  }

  /// What the rules say of the student on screen, once the page shows it.
  @discardableResult
  func studentShown(_ at: SourceLocation = #_sourceLocation) async throws -> Rules.StudentPageShown {
    guard case .student(let id) = desk.place else { throw CocoaError(.featureUnsupported) }
    let says = try await Self.studentSays(desk, of: id)
    let all = [says.student.name] + says.tabs.map { $0.figure.isEmpty ? $0.name : "\($0.name), \($0.figure)" }
    // Every word is read once at each look: going through a whole page as VoiceOver does takes a while.
    try await until(sourceLocation: at) {
      let words = spoken.words
      return all.allSatisfy { one in words.contains { $0.contains(one) } }
    }
    return says
  }

  struct StudentTab {
    let words: String
    /// What VoiceOver calls it.
    let role: String
    let isOpen: Bool
  }

  var studentTabs: [StudentTab] {
    let all = spoken.parts(of: spoken.window)
    let list = all.first { SpokenWindow.asked($0, "accessibilityLabel") as? String == Rules.StudentLabels.tabs }
    return (list.map(spoken.parts(of:)) ?? []).dropFirst().compactMap { part in
      let role = SpokenWindow.asked(part, "accessibilityRole") as? String ?? ""
      guard let words = SpokenWindow.asked(part, "accessibilityLabel") as? String, role.hasSuffix("Button") else {
        return nil
      }
      let isOpen =
        part.responds(to: NSSelectorFromString("isAccessibilitySelected"))
        && part.value(forKey: "accessibilitySelected") as? Bool == true
      return StudentTab(words: words, role: role, isOpen: isOpen)
    }
  }
  private var openStudentTab: String? { studentTabs.first(where: \.isOpen)?.words }
  func isOn(studentTab tab: String) -> Bool { openStudentTab?.hasPrefix(tab) == true }
  func open(studentTab tab: String) async throws {
    try spoken.press(try #require(studentTabs.first { $0.words.hasPrefix(tab) }).words)
    try await until { isOn(studentTab: tab) }
  }

  /// The titles a count has opened, in their own window.
  var openTitles: NSWindow? { spoken.window.childWindows?.first { "\(Swift.type(of: $0))".contains("Popover") } }
}
