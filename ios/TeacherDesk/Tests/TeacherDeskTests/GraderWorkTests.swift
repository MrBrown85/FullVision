import AppKit
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A student's work on the Mac: what is marked on it, added to it and said of it is saved, for that student alone.
extension GraderTests {
  /// Opens the first student who has this in, on a piece that takes work.
  private func open(
    _ page: GraderInWindow, _ work: String, where fits: (Rules.GraderWorkSide) -> Bool
  ) async throws -> Grader {
    let grader = try await page.open(0, work)
    for _ in page.grid.shown.sheet.rows {
      if let side = grader.shown.work, fits(side) { return grader }
      guard grader.shown.bar.next.studentId != nil else { break }
      let was = grader.shown.cell
      grader.step(\.next)
      try await until { grader.shown.cell != was }
    }
    throw CancellationError()
  }

  @Test("H1 H6 H10 H12 T9: a mark is saved as it is made, Undo takes it off, and Escape puts the tools away first")
  func marksAPage() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await open(page, "sci8a4") { !$0.pages.isEmpty && $0.markUp != nil }
    let look = grader.work.look
    let sheets: () -> [SheetView] = { page.sheet?.contentView?.all(SheetView.self) ?? [] }
    try await until { sheets().first?.picture != nil && sheets().first?.frame.width ?? 0 > 100 }
    let sheet = try #require(sheets().first)
    let marks: () async throws -> Int = {
      try await page.desk.door.rules.marksShown(
        grader.place.classId, pages: [Rules.TurnedPage(page: sheet.page, turn: 0)], stroke: nil
      ).pages[0].marks.count
    }
    let was = try await marks()
    try page.press("m")
    try await until { look.isDown }
    for x in [0.2, 0.3, 0.4] {
      let at = Door.PagePoint(x: x, y: 0.5)
      if x == 0.2 { look.press(on: sheet, at: at) } else { look.draw(to: at) }
    }
    look.lift()
    try await until { try await marks() == was + 1 }
    // A place on the page is the same one back.
    let back = sheet.place(of: sheet.convert(sheet.point(of: Door.PagePoint(x: 0.25, y: 0.75)), to: nil))
    #expect(abs(back.x - 0.25) < 0.01 && abs(back.y - 0.75) < 0.01)
    try await until { look.marks?.canUndo == true }
    #expect(grader.undoMark(again: false))
    try await until { try await marks() == was }
    try page.press("Escape")
    try await until { !look.isDown }
    #expect(page.sheet != nil)
  }

  @Test("F11 F12 B18 B19: a photo goes in for that student, a file that is none says why, and Unsubmit asks first")
  func addsWork() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await open(page, "sci8a4") { $0.add != nil }
    let (cell, door) = (grader.shown.workCell, page.desk.door)
    let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let (words, photo) = (folder.appending(path: "notes.txt"), folder.appending(path: "photo.png"))
    try Data("Not a photo".utf8).write(to: words)
    let image = NSImage(size: NSSize(width: 300, height: 400), flipped: false) {
      NSColor.white.setFill()
      $0.fill()
      return true
    }
    let tiff = try #require(image.tiffRepresentation)
    try #require(NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])).write(to: photo)
    #expect(await WorkFiles.add([photo, words], for: cell, door, page.desk.resources).isEmpty == false)
    await grader.read()
    #expect(grader.shown.work?.pages.isEmpty == true)
    #expect(await WorkFiles.add([photo], for: cell, door, page.desk.resources) == "")
    await grader.read()
    #expect(grader.shown.work?.pages.count == 1)
    grader.unsubmit(cell, try #require(grader.shown.unsubmit))
    try await until { page.question?.canPress(Labels.unsubmit) == true }
    #expect(grader.shown.work?.pages.count == 1)
    try #require(page.question).press(Labels.unsubmit)
    try await until { grader.shown.work?.add != nil }
  }

  @Test("J9 J26 J30: a comment at a moment is saved with the recording, for the student who sent it")
  func commentsOnARecording() async throws {
    let page = try await GraderInWindow(mac)
    defer { page.close() }
    let grader = try await open(page, "sci8a5") { $0.recording?.parts.isEmpty == false }
    let listening = grader.work.listening
    try await until { listening.shown?.card != nil }
    let had = try #require(listening.shown).moments.count
    listening.add(at: 3000, on: grader.shown.cards.first?.rowId, "Louder here.")
    try await until { listening.shown?.moments.count == had + 1 }
    let cell = grader.shown.workCell
    await listening.leave()
    let kept = try await page.desk.door.engine.call(
      "RecordingData.comments('sci8', 'sci8a5', '\(cell.studentId.rawValue)')")
    #expect(kept?.contains("Louder here.") == true)
  }
}
