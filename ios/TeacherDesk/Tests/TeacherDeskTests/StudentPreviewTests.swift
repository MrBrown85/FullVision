import AppKit
import PDFKit
import Testing
import WebKit

@testable import TeacherDesk
@testable import TeacherKit

/// Preview as Student on the Mac: a handout's Save and Print are the Mac's own, and it closes when the Student Page goes
/// off (docs/plans/student-parity.md, AA and AB).
@MainActor
struct StudentPreviewTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private struct Opened {
    let desk: Desk
    let preview: StudentPreview
    let page: PageInWindow
  }

  /// `at`: the student's place in the list. `setUp` is run in the data layer first.
  private func open(at: Int = 0, setUp: String = "") async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(
      mac, setUp: "[saveReturnSettings('sci8', { student_page_enabled: true }), \(setUp)]")
    let classId = Door.ClassId(rawValue: "sci8")
    let student = try await desk.door.readStudents(classId, order: .lastName)[at]
    let preview = StudentPreview(desk, classId, student)
    let page = PageInWindow(
      desk, showing: StudentPreviewSheet(preview: preview, room: CGSize(width: 1000, height: 800)),
      size: NSSize(width: 1000, height: 800))
    try await until { preview.phase == .open }
    return Opened(desk: desk, preview: preview, page: page)
  }

  // AB8
  @Test func aHandoutIsSavedAndPrintedByTheMac() async throws {
    let opened = try await open()
    let preview = opened.preview
    defer { opened.page.close() }
    let saved = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).pdf")
    var name = ""
    preview.savePanel = SavePanel {
      name = $0
      return saved
    }
    let file = PrintedFile()
    preview.printPanel = file.panel
    // The page the student's phone would have of it, then its own Save and Print.
    let script = """
      const at = Object.assign(document.createElement('canvas'), { width: 80, height: 100 });
      at.getContext('2d').fillRect(10, 10, 40, 40);
      const pages = [{ url: at.toDataURL('image/jpeg') }];
      return HandoutOut[how](pages, 'Cell Map');
      """
    _ = try await preview.view.callAsyncJavaScript(script, arguments: ["how": "save"], contentWorld: .page)
    try await until { FileManager.default.fileExists(atPath: saved.path) }
    #expect(name == "Cell Map.pdf" && PDFDocument(url: saved)?.pageCount == 1)
    _ = try await preview.view.callAsyncJavaScript(script, arguments: ["how": "print"], contentWorld: .page)
    #expect(PDFDocument(url: file.url)?.pageCount == 1)
    #expect(preview.phase == .open && !preview.isDone)
  }

  // AA9
  @Test func itClosesWhenTheStudentPageGoesOff() async throws {
    let opened = try await open()
    let preview = opened.preview
    defer { opened.page.close() }
    #expect(!preview.isDone)
    _ = try await opened.desk.door.engine.call("saveReturnSettings('sci8', { student_page_enabled: false })")
    try await until { preview.isDone }
  }

  // AB13: a student left out by Choose Students doesn't see the work, unless something of theirs is on it. A chosen one
  // does. The rule is docs/decisions/2026-12-24-a-student-left-out-keeps-what-is-theirs.md.
  @Test(arguments: [true, false]) func aStudentLeftOutDoesNotSeeTheWork(_ isLeftOut: Bool) async throws {
    let opened = try await open(
      at: isLeftOut ? 0 : 1,
      setUp: """
        (() => {
          const { id } = FullVisionDoor.readStudents('sci8', 'lastName')[0];
          const from = getAssessments('sci8').find(one => !one.isDraft && one.scoreMode === 'points');
          const made = (id, title) =>
            ({ ...from, id, title, excludedStudents: [sid], dueDate: '', date: '', groupId: null, handouts: [] });
          const sid = id;
          saveAssessments('sci8', getAssessments('sci8').concat([
            made('kiwi-1', 'Kiwi Left Out'), made('kiwi-2', 'Kiwi Missing')]));
          setAssignmentStatus('sci8', sid, 'kiwi-2', 'NS');
        })()
        """)
    let preview = opened.preview
    defer { opened.page.close() }
    let seen =
      try await preview.view.callAsyncJavaScript(
        "return document.body.textContent", arguments: [:], contentWorld: .page) as? String ?? ""
    #expect(seen.contains("Kiwi Missing"))
    #expect(seen.contains("Kiwi Left Out") == !isLeftOut)
  }
}
