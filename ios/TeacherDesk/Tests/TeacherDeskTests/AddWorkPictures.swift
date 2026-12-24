import AppKit
import PDFKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

extension GradebookPictures {
  /// Add Work with files placed and waiting, in Column and in Grid, a scan being split, and the two group boxes.
  @Test(.enabled(if: folder != nil), arguments: [NSAppearance.Name.aqua, .darkAqua])
  func takesAddWork(_ look: NSAppearance.Name) async throws {
    let desk = try await PageInWindow.demoDesk(try OneMac())
    let (day, classId) = (look == .aqua ? "light" : "dark", try #require(desk.classId))
    let list = try await desk.door.rules.readWorkPage(classId, asked: .nothing).list
    let cards = list.folders.flatMap(\.cards) + list.loose
    let work = try #require(cards.first { $0.title == "Cell Microscope Lab" })
    desk.place = .addWork(work.id)
    let page = PageInWindow(desk, look: look)
    defer { page.close() }
    try await until { desk.work?.page?.rows.isEmpty == false }
    let model = try #require(desk.work)
    let rows = try #require(model.page?.rows)
    let files =
      try rows.prefix(3).map { try sheet("\($0.name).jpg", 1) } + [sheet("scan 12.jpg", 1), sheet("Mia.txt", 1)]
    model.give(files, to: nil)
    try await Task.sleep(for: .seconds(4))
    try take(page.spoken.window, "addwork-column-\(day)")
    model.act { try await $0.addWorkLayout(.grid) }
    try await Task.sleep(for: .seconds(2))
    try take(page.spoken.window, "addwork-grid-\(day)")
    model.act { try await $0.addWorkLayout(.column) }
    model.split(try sheet("pile.pdf", 12))
    try await until { model.shown?.scan?.split != nil }
    model.split(.per, 2)
    _ = try await desk.door.rules.nameChosen(0, studentId: rows[4].studentId)
    try await Task.sleep(for: .seconds(4))
    try take(page.spoken.window, "addwork-split-\(day)")
    let lab = try #require(cards.first { $0.title == "Light Refraction Lab" })
    for (box, name) in [("asking", "groups-asking"), ("change", "groups-change")] {
      let size = box == "asking" ? NSSize(width: 820, height: 480) : NSSize(width: 1040, height: 640)
      let shown =
        box == "asking"
        ? PageInWindow(
          desk, showing: GroupsAsking(classId: classId, assessmentId: lab.id) { _ in }, look: look, size: size)
        : PageInWindow(
          desk, showing: ChangeGroups(classId: classId, assessmentId: lab.id, asked: nil) {}, look: look, size: size)
      defer { shown.close() }
      try await Task.sleep(for: .seconds(2))
      try take(shown.spoken.window, "\(name)-\(day)")
    }
  }

  private func sheet(_ name: String, _ pages: Int) throws -> URL {
    let url = try Scratch.made().appending(path: name)
    let image = NSImage(size: NSSize(width: 612, height: 792), flipped: false) { box in
      NSColor.white.setFill()
      box.fill()
      for line in 0..<16 {
        ("Name: ____________   The plates move apart." as NSString).draw(
          at: NSPoint(x: 50, y: 730 - line * 42), withAttributes: [.font: NSFont.systemFont(ofSize: 22)])
      }
      return true
    }
    let pdf = PDFDocument()
    for at in 0..<pages { pdf.insert(try #require(PDFPage(image: image)), at: at) }
    let rep = try #require(image.tiffRepresentation.flatMap(NSBitmapImageRep.init))
    let data = name.hasSuffix("pdf") ? pdf.dataRepresentation() : rep.representation(using: .jpeg, properties: [:])
    try #require(data).write(to: url)
    return url
  }
}
