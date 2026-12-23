import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The app's window on a student's page in Demo Mode, read and pressed as VoiceOver does.
@MainActor
final class StudentInWindow {
  static let demo = Door.ClassId(rawValue: "sci8")

  let desk: Desk
  private(set) var spoken: SpokenWindow!
  /// The addresses its links opened.
  private(set) var opened: [String] = []

  /// `page` is what the window shows: the whole app, unless a test needs the page by itself.
  init(_ desk: Desk, look: NSAppearance.Name = .aqua, width: CGFloat = 1440, page: StudentPage? = nil) {
    self.desk = desk
    let opens = OpenURLAction { [weak self] url in
      self?.opened.append(url.absoluteString)
      return .handled
    }
    let view = Group { if let page { page.environment(desk) } else { DeskWindow(desk: desk) } }
    // As it is with the teacher in it: blue buttons are blue.
    spoken = SpokenWindow(view.environment(\.openURL, opens).environment(\.controlActiveState, .key), look: look)
    spoken.window.setContentSize(NSSize(width: width, height: 900))
  }

  /// `setUp` is run in the data layer first, to give the sample class what it lacks. The first student by last name is
  /// open, or the one at `at`.
  static func open(_ mac: OneMac, setUp: String = "0", at: Int = 0) async throws -> StudentInWindow {
    let (desk, all) = try await sample(mac, setUp: setUp)
    desk.place = .student(all[at].id)
    let page = StudentInWindow(desk)
    _ = try await page.settled()
    return page
  }

  /// Demo Mode and its students by last name.
  static func sample(_ mac: OneMac, setUp: String = "0") async throws -> (Desk, [Door.Student]) {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    _ = try await desk.door.engine.call(setUp)
    return (desk, try await desk.door.readStudents(demo, order: .lastName))
  }

  static func says(_ desk: Desk, _ id: Door.StudentId) async throws -> Rules.StudentPageShown {
    let link = Rules.StudentPageLink(tab: "", observation: "", hadWork: false)
    return try #require(try await desk.door.rules.readStudentPage(demo, studentId: id, link: link).shown)
  }

  func close() { spoken.close() }
  func run(_ script: String) async throws { _ = try await desk.door.engine.call(script) }

  /// What the rules say of the student on screen, once the page shows it.
  @discardableResult
  func settled(_ at: SourceLocation = #_sourceLocation) async throws -> Rules.StudentPageShown {
    guard case .student(let id) = desk.place else { throw CocoaError(.featureUnsupported) }
    let says = try await Self.says(desk, id)
    try await shows(says.student.name, at)
    for tab in says.tabs { try await shows("\(tab.name), \(tab.figure)", at) }
    return says
  }

  func shows(_ words: String, _ at: SourceLocation = #_sourceLocation) async throws {
    for _ in 0..<1000 where !has(words) { try await Task.sleep(for: .milliseconds(20)) }
    #expect(has(words), "\(words) is not in \(spoken.words)", sourceLocation: at)
  }
  func has(_ words: String) -> Bool { spoken.words.contains { $0.contains(words) } }

  struct Tab {
    let words: String
    /// What VoiceOver calls it.
    let role: String
    let isOpen: Bool
  }

  var tabs: [Tab] {
    let all = spoken.parts(of: spoken.window)
    let list = all.first { SpokenWindow.asked($0, "accessibilityLabel") as? String == Rules.StudentLabels.tabs }
    return (list.map(spoken.parts(of:)) ?? []).dropFirst().compactMap { part in
      guard let words = SpokenWindow.asked(part, "accessibilityLabel") as? String, words.contains(", ") else {
        return nil
      }
      let isOpen =
        part.responds(to: NSSelectorFromString("isAccessibilitySelected"))
        && part.value(forKey: "accessibilitySelected") as? Bool == true
      return Tab(words: words, role: SpokenWindow.asked(part, "accessibilityRole") as? String ?? "", isOpen: isOpen)
    }
  }
  var openTab: String? { tabs.first(where: \.isOpen)?.words }
  func isOpen(_ tab: String) -> Bool { openTab?.hasPrefix(tab) == true }
  func open(tab: String) async throws {
    try spoken.press(try #require(tabs.first { $0.words.hasPrefix(tab) }).words)
    try await until { isOpen(tab) }
  }

  /// The titles a count has opened, in their own window.
  var titles: NSWindow? { spoken.window.childWindows?.first { "\(type(of: $0))".contains("Popover") } }
}
