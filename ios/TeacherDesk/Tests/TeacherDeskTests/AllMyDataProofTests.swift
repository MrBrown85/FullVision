import Foundation
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Download All My Data on the Mac: lines E1 to E10 of docs/plans/settings-parity.md. The web's own code makes the file in
/// the Mac's engine; here it is saved, opened and read. What each cell says is in tests/export-all.test.js.
@MainActor
struct AllMyDataProofTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Demo Mode's class showing both grades, with one of each thing it lacks, and two copies of it: one on letters and
  /// one archived (e2e/new-download-all-my-data.spec.js has the same).
  private static let moreClasses = """
    (() => {
      const read = kind => JSON.parse(localStorage.getItem(`gb-${kind}-sci8`));
      const put = (kind, value) => localStorage.setItem(`gb-${kind}-sci8`, JSON.stringify(value));
      const area = read('learningmap').sections[0].id;
      put('goals', { st1: { [area]: 'Ask one question a day.' } });
      put('overrides', { st1: { [area]: { level: 4, calculated: 3, reason: 'Oral evidence.', date: '2026-12-02' } } });
      const link = { id: 'r1', assessment_id: read('assessments')[0].id, kind: 'link', title: 'Lab Safety' };
      put('assessment-resources', { rows: [{ ...link, url: 'https://example.com/lab' }] });
      const keys = Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at));
      for (const key of keys.filter(name => name.endsWith('-sci8')))
        for (const id of ['sci9', 'sci7']) localStorage.setItem(key.replace(/sci8$/, id), localStorage.getItem(key));
      const { st1 } = read('scores');
      const few = JSON.stringify(read('students').slice(0, 2));
      for (const id of ['sci9', 'sci7']) {
        localStorage.setItem('gb-scores-' + id, JSON.stringify({ st1 }));
        localStorage.setItem('gb-students-' + id, few);
      }
      const course = { gradeLevel: '8', levelOrder: 'asc' };
      localStorage.setItem('gb-courses', JSON.stringify({
        sci8: { ...course, id: 'sci8', name: 'Science 8', block: 'A', gradingSystem: 'both' },
        sci9: { ...course, id: 'sci9', name: 'Science 9', block: 'B', gradingSystem: 'letter' },
        sci7: { ...course, id: 'sci7', name: 'Science 7', gradingSystem: 'proficiency', archived: true },
      }));
    })()
    """

  private func demo() async throws -> Desk {
    let desk = try mac.desk()
    await desk.open()
    if desk.phase == .signIn { await desk.startDemo() }
    #expect(desk.phase == .open)
    return desk
  }

  /// Asks for the file as the menu does, and opens it.
  private func made(_ desk: Desk) async throws -> (name: String, book: Workbook) {
    let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    var file: URL?
    let panel = SavePanel(
      ask: {
        file = folder.appending(path: $0)
        return file
      }, tell: { Issue.record($0) })
    await desk.downloadAllMyData(in: panel)
    let saved = try #require(file)
    return (saved.lastPathComponent, try Workbook(saved))
  }

  @Test func savesEveryClassInOneFile() async throws {
    _ = try await demo().door.engine.call(Self.moreClasses)
    let (name, book) = try await made(try await demo())
    // E1: named FullVision, the teacher's name and the date.
    #expect(name.wholeMatch(of: /FullVision – Demo Teacher – \d{4}-\d\d-\d\d\.xlsx/) != nil)
    // E4 E5: a sheet for each kind of thing. E9: the archived class comes last, and is marked.
    let kinds = [
      "Rubric Levels", "Feedback", "Observations", "Reports", "Reflections", "Goals & Reflections", "Grade Overrides",
      "Handouts and Links", "Bulletins", "Bulletins Seen", "Quizzes", "Quiz Answers",
    ]
    let classes = ["A · Science 8", "B · Science 9", "Science 7 (Archived)"]
    #expect(book.names == ["Contents", "Summary"] + classes + kinds)
    #expect(try book.rows("Quizzes").joined().contains { $0.contains("Right Answer") })
    // E2: Contents names every sheet, and E8: says photos are left out. Summary has a line for every student of a class.
    let contents = try book.rows("Contents").joined()
    #expect(book.names.dropFirst().allSatisfy { sheet in contents.contains { $0.contains(sheet) } })
    #expect(contents.contains { $0.contains("hotos") })
    let summary = try book.rows("Summary")
    #expect(summary.count { $0.first?.contains("Science 8") == true } == 27)
    #expect(summary.contains { $0.contains("Missing") && $0.contains("Late") })
    // E3: a gradebook for each class, down to its Class Average, with the levels' colours. E7: grades read as the class
    // shows them.
    let sheets = try classes.map(book.rows)
    #expect(sheets.allSatisfy { sheet in sheet.contains { $0.first == "Class Average" } })
    #expect(sheets[2].joined().contains { $0.contains("Archived") })
    let grades = sheets.map { sheet in sheet.compactMap { $0.dropFirst().first }.filter { $0.contains(/\d/) } }
    #expect(grades[0].contains { $0.contains(/^\d\.\d · .*%$/) })
    #expect(grades[1].contains { $0.hasSuffix("%") } && !grades[1].contains { $0.contains(/^\d\.\d/) })
    #expect(grades[2].contains { $0.contains(/^\d\.\d$/) } && !grades[2].contains { $0.hasSuffix("%") })
    #expect(book.styles.contains("<fgColor rgb="))
  }

  // E6: a sheet with nothing in it is left out. E10: a line says which class is loading, and goes away; when the file
  // can't be made it says to try again.
  @Test func saysWhatItIsDoingAndWhenItCannot() async throws {
    let one = try OneClassChanged()
    one.serve(mac, others: [one.another(2, "Science 9")])
    let desk = try await mac.signedIn()
    mac.server.hold("get_class_bundle")
    let making = Task { try await made(desk) }
    try await until { try await desk.door.readMaking() == "Loading class 2 of 2…" }
    mac.server.letGo("get_class_bundle")
    let (_, book) = try await making.value
    #expect(!book.names.contains("Quizzes"))
    #expect(try await desk.door.readMaking() == "")

    _ = try await desk.door.engine.call("void (URL.createObjectURL = () => { throw new Error('No room.'); })")
    await desk.downloadAllMyData(in: SavePanel(ask: { _ in nil }, tell: { Issue.record($0) }))
    #expect(try await desk.door.readMaking() == "The file could not be made. Please try again.")
    try await until { try await desk.door.readMaking() == "" }
  }
}

/// A spreadsheet as any app reads it: a zip of XML.
private struct Workbook {
  let names: [String]
  let styles: String
  private let sheets: [[[String]]]

  init(_ file: URL) throws {
    let folder = file.deletingLastPathComponent().appending(path: "opened")
    let unzip = try Process.run(URL(filePath: "/usr/bin/unzip"), arguments: ["-q", file.path, "-d", folder.path])
    unzip.waitUntilExit()
    #expect(unzip.terminationStatus == 0)
    let xl = folder.appending(path: "xl")
    let book = try XMLDocument(contentsOf: xl.appending(path: "workbook.xml"))
    names = try book.nodes(forXPath: "//sheet/@name").compactMap(\.stringValue)
    let shared = try XMLDocument(contentsOf: xl.appending(path: "sharedStrings.xml"))
    let words = try shared.nodes(forXPath: "//si").map { $0.stringValue ?? "" }
    sheets = try names.indices.map { at in
      let sheet = try XMLDocument(contentsOf: xl.appending(path: "worksheets/sheet\(at + 1).xml"))
      return try sheet.nodes(forXPath: "//row").map { row in
        (row as? XMLElement)?.elements(forName: "c").map { cell in
          let value = cell.elements(forName: "v").first?.stringValue ?? ""
          return cell.attribute(forName: "t")?.stringValue == "s" ? words[Int(value) ?? 0] : value
        } ?? []
      }
    }
    styles = try String(contentsOf: xl.appending(path: "styles.xml"), encoding: .utf8)
  }

  func rows(_ sheet: String) throws -> [[String]] { sheets[try #require(names.firstIndex(of: sheet))] }
}
