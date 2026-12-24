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

  private func open() async throws -> Opened {
    let desk = try await PageInWindow.demoDesk(
      mac, setUp: "saveReturnSettings('sci8', { student_page_enabled: true })")
    let classId = Door.ClassId(rawValue: "sci8")
    let student = try await desk.door.readStudents(classId, order: .lastName)[0]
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
}
