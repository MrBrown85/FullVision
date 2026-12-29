import AppKit
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.ClassSettingsPageLabels

/// Class Settings' Student Page when the teacher leaves it before the server has answered: what students see stays as it
/// was, and no more cards are made (docs/plans/class-settings-parity.md, H6 H10 I18).
@MainActor @Suite(.inTime)
struct StudentPageLeftTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The class's Student Page tab, with its page on.
  private func opened(_ one: OneClassChanged) async throws -> PageInWindow {
    one.serve(mac)
    mac.server.answer("list_student_cards", [Any]())
    mac.server.answer("course_draft_count", 0)
    let desk = try await mac.signedIn()
    let page = PageInWindow(desk, at: .classSettings(try #require(desk.classId), tab: "student-page"))
    try await page.shows(Labels.returnGrades)
    return page
  }

  /// The page's own switch, pressed as VoiceOver does, by its name. The tab over it has the same name.
  private func flip(_ page: PageInWindow) throws {
    func top(_ one: NSObject) -> CGFloat { (one.value(forKey: "accessibilityFrame") as? NSValue)?.rectValue.maxY ?? 0 }
    let all = page.spoken.parts(of: page.spoken.window).filter {
      SpokenWindow.asked($0, "accessibilityRole") as? String == "AXCheckBox"
        && SpokenWindow.asked($0, "accessibilityLabel") as? String == "Student Page"
    }
    _ = try #require(all.min { top($0) < top($1) }).perform(NSSelectorFromString("accessibilityPerformPress"))
  }

  @Test("H10: the page is turned off only for a teacher still there when the drafts are counted")
  func leavingTheCountChangesNothing() async throws {
    var one = try OneClassChanged()
    one.course.merge(["student_page_enabled": true, "return_grades": "on_return"]) { $1 }
    let page = try await opened(one)
    defer { page.close() }
    let (desk, server) = (page.desk, mac.server)
    let (tab, isOff) = (desk.place, #""student_page_enabled":false"#)
    func sent(_ words: String) -> Bool {
      server.requests.contains {
        $0.name == "update_course" && String(bytes: $0.body, encoding: .utf8)?.contains(words) == true
      }
    }
    server.hold("course_draft_count")
    try flip(page)
    try await until { server.count("course_draft_count") == 1 }
    desk.place = .page(.dashboard)
    try await until { !page.has(Labels.returnGrades) }
    server.letGo("course_draft_count")
    // Another change, by a teacher still here, asked once the drafts are counted. The first one's would be sent before it.
    let id = try #require(desk.classId)
    _ = try await desk.door.countDrafts(id)
    let here = StudentPageModel(desk, id, SettingsTalk())
    here.came()
    await here.change(.returns, Door.PageChange(isOn: nil, returns: .onSave))
    try await until { sent(#""return_grades":"on_save""#) }
    #expect(!sent(isOff))

    desk.place = tab
    try await page.shows(Labels.returnGrades)
    #expect(page.has(Labels.isOnSays))
    try flip(page)
    try await until { sent(isOff) }
  }

  @Test("H6: opening the tab makes no choice for a teacher who has made none")
  func noChoiceIsMade() async throws {
    var one = try OneClassChanged()
    one.course.merge(["student_page_enabled": true, "return_grades": NSNull()]) { $1 }
    let page = try await opened(one)
    defer { page.close() }
    try await page.shows(Labels.notChosen)
    #expect(mac.server.count("update_course") == 0)
  }

  @Test(
    "I18: more than 250 cards go in batches, and leaving stops the rest and prints nothing", arguments: [false, true])
  func leavingStopsTheCards(_ leaves: Bool) async throws {
    var one = try OneClassChanged()
    one.course["student_page_enabled"] = true
    let first = try #require(one.list("students").first)
    one.book["students"] = (0..<260).map { at in
      first.merging([
        "enrollment_id": String(format: "0c000000-0000-4000-8000-%012d", at),
        "student_id": String(format: "0d000000-0000-4000-8000-%012d", at), "last_name": "Student \(at)",
      ]) { $1 }
    }
    let page = try await opened(one)
    defer { page.close() }
    let (server, here) = (mac.server, page.desk.place)
    let make = "Make and Print 260 Cards"
    try await page.shows(make)
    server.answer(
      "teacher-cards",
      [
        "replayed": false,
        "results": (0..<250).map { at in
          [
            "enrollment_id": String(format: "0c000000-0000-4000-8000-%012d", at), "result": "made", "seq": 1,
            "card_id": String(format: "0e000000-0000-4000-8000-%012d", at), "code": "K7M4-QX2P",
          ]
        },
      ])
    server.hold("teacher-cards")
    try await until { page.spoken.canPress(make) }
    try page.spoken.press(make)
    try await until { server.count("teacher-cards") == 1 }
    #expect(server.count("teacher-cards") == 1, "\(page.spoken.words)")
    if leaves {
      page.desk.place = .page(.dashboard)
      try await until { !page.has(make) }
      try await Task.sleep(for: .milliseconds(300))
    }
    server.letGo("teacher-cards")
    if leaves {
      try await Task.sleep(for: .seconds(1))
      #expect(server.count("teacher-cards") == 1)
      page.desk.place = here
      try await page.shows(Labels.returnGrades)
      #expect(!page.has("went to the printer") && !page.spoken.canPress(Labels.printAgain))
    } else {
      try await page.shows("went to the printer")
      #expect(server.count("teacher-cards") == 2)
    }
  }

  @Test("A8: looking at another class here, an archived one too, keeps its photos another year")
  func lookingAtAClassOpensIt() async throws {
    let one = try OneClassChanged()
    let old = one.another(2, "Science 9", archived: true)
    one.serve(mac, others: [old])
    let desk = try await mac.signedIn()
    let id = Door.ClassId(rawValue: try #require(old["id"] as? String))
    func isNoted() -> Bool {
      mac.server.requests.contains {
        $0.name == "note_course_opened" && String(bytes: $0.body, encoding: .utf8)?.contains(id.rawValue) == true
      }
    }
    #expect(!isNoted())
    let page = PageInWindow(desk, at: .classSettings(id, tab: "details"))
    defer { page.close() }
    try await until { isNoted() }
  }
}
