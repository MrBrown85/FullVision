import AppKit
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// ⋯ and its Export, on the Mac: lines B16, M13 and M14 of docs/plans/gradebook-parity.md. A stand-in answers for the save
/// panel. What each cell of the file says is in features/gradebook/tests/exportFile.test.ts.
@MainActor
struct GradebookExportProofTests {
  let mac: OneMac
  init() throws { mac = try OneMac() }

  /// A folder of the test's own to save in.
  private func folder() throws -> URL {
    let made = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: made, withIntermediateDirectories: true)
    return made
  }

  private func cells(_ line: String) -> [String] {
    line.dropFirst().dropLast().components(separatedBy: "\",\"")
  }

  // B16 M13 M14: ⋯, before + New Assessment, holds Export. It saves the web's own file under the web's own name: the whole
  // class by last name, the newest work first and a Class Average row, whatever is filtered and searched for.
  @Test func moreHoldsExportWhichSavesTheWholeClass() async throws {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    let folder = try folder()
    defer { try? FileManager.default.removeItem(at: folder) }
    var names: [String] = []
    let panel = SavePanel(
      ask: { name in
        names.append(name)
        return folder.appending(path: name)
      }, tell: { Issue.record($0) })
    let page = try await GradebookWindow(desk, savePanel: panel)
    defer { page.close() }
    try await until { page.sheet?.rows.count == 27 }
    let all = try #require(page.sheet)
    try await page.write("Cece")
    try page.pressInBar(1)
    try await until { (page.sheet?.rows.count ?? 27) < 27 && (page.sheet?.pieces.count ?? 0) < all.pieces.count }

    let menu = try #require(page.openMore())
    try await until { !menu.items.isEmpty }
    // The first is the button's own face.
    #expect(menu.items.dropFirst().map(\.title) == ["Print Grades", "Export"])
    menu.performActionForItem(at: 2)
    let classId = try #require(desk.classId)
    let file = try await desk.door.rules.exportFile(classId)
    try await until { FileManager.default.fileExists(atPath: folder.appending(path: file.name).path) }
    #expect(names == [file.name] && file.name.hasSuffix("_scores.csv"))
    let text = try String(contentsOf: folder.appending(path: file.name), encoding: .utf8)
    #expect(text == file.text)

    let lines = text.components(separatedBy: "\n").map(cells)
    // A student goes by the full first name here, and by the preferred one on the page.
    func last(_ name: String) -> Substring? { name.split(separator: " ").last }
    #expect(lines.dropFirst().dropLast().map { last($0[0]) } == all.rows.map { last($0.student.name) })
    #expect(lines.last?.first == "Class Average" && lines.allSatisfy { $0.count == lines[0].count })
    let days = lines[0].suffix(all.pieces.count).compactMap { $0.split(separator: "(").last }
    #expect(days == days.sorted(by: >) && days.count == all.pieces.count)
    #expect(lines[0].contains("Overall") && lines[0].contains("Final %"))
  }

  // M13: Cancel writes nothing, and a folder that can't be written says why. A score still being typed is in the file.
  @Test func cancelWritesNothingAndAFailureSaysWhy() async throws {
    let page = try await GridInWindow(mac)
    let folder = try folder()
    defer { try? FileManager.default.removeItem(at: folder) }
    var (asked, told): (Int, [any Error]) = (0, [])
    let cancelled = SavePanel(
      ask: { _ in
        asked += 1
        return nil
      }, tell: { told.append($0) })
    page.model.export(page.desk, in: cancelled)
    try await until { asked == 1 }
    try await page.settle()
    #expect(try FileManager.default.contentsOfDirectory(atPath: folder.path).isEmpty && told.isEmpty)

    let file = folder.appending(path: "a.csv")
    let chosen = SavePanel(ask: { _ in file }, tell: { told.append($0) })
    try FileManager.default.setAttributes([.posixPermissions: 0o500], ofItemAtPath: folder.path)
    page.model.export(page.desk, in: chosen)
    try await until { told.count == 1 }
    #expect((told[0] as? CocoaError)?.code == .fileWriteNoPermission)
    #expect(!told[0].localizedDescription.isEmpty && !FileManager.default.fileExists(atPath: file.path))

    try FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: folder.path)
    let column = try page.column("sci8q12")
    try await page.click(0, column)
    try await page.press("7")
    try #require(page.model.box != nil)
    page.model.export(page.desk, in: chosen)
    try await until { FileManager.default.fileExists(atPath: file.path) }
    #expect(try await page.saved(0, column).points == 7)
    let classId = try #require(page.desk.classId)
    let now = try await page.desk.door.rules.exportFile(classId)
    #expect(try String(contentsOf: file, encoding: .utf8) == now.text)
  }
}
