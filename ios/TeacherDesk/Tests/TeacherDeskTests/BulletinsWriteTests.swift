import AppKit
import CoreGraphics
import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// Writing and changing a bulletin on the Mac, and who has seen it (docs/plans/observations-bulletins-parity.md P to W).
@MainActor
struct BulletinsWriteTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// The page by itself, on a model the test holds.
  private func opened(_ desk: Desk) async throws -> BulletinsModel {
    let model = BulletinsModel(desk, try #require(desk.classId))
    try await model.desk.door.refreshBulletins(model.classId)
    try await until {
      try await model.read()
      return model.shown?.state != .coming && model.box != nil
    }
    return model
  }

  private func cards(_ model: BulletinsModel) async throws -> [Rules.BulletinShown] {
    try await model.read()
    return model.shown?.feed.sections.flatMap(\.cards) ?? []
  }

  private func write(_ model: BulletinsModel, _ text: String) async throws {
    model.open()
    try await until { model.isWriting }
    model.write { $0.text = text }
    try await until { model.box?.canPost == true && model.box?.words.text == text }
  }

  @Test("P7 R1 V1 V9 U6: what is typed is posted, Cancel can be undone, and an edit sets a half-written one aside")
  func writesAndChanges() async throws {
    let model = try await opened(try await PageInWindow.demoDesk(mac))
    // Every key is kept, in order, whatever the rules are still answering.
    model.open()
    for text in ["B", "Br", "Bring a pen."] { model.write { $0.text = text } }
    try await until { model.box?.words.text == "Bring a pen." }
    model.cancel()
    try await until { model.box?.canUndo == true && !model.isWriting }
    model.undoCancel()
    try await until { model.words?.text == "Bring a pen." && model.isWriting }
    model.send()
    try await until { try await cards(model).contains { $0.bulletin.words == "Bring a pen." } }
    #expect(!model.isWriting)

    let mine = try #require(try await cards(model).first { $0.bulletin.words == "Bring a pen." }).bulletin
    try await write(model, "Half")
    model.edit(mine.id)
    try await until { model.box?.isEditing == true && model.words?.text == "Bring a pen." }
    model.write { $0.text = "Bring two pens." }
    model.send()
    try await until { try await cards(model).contains { $0.bulletin.words == "Bring two pens." } }
    try await until { model.words?.text == "Half" && model.box?.isEditing == false }
    #expect(try await model.desk.door.hasUnsaved())
    model.delete(mine.id)
    try await until { try await !cards(model).contains { $0.bulletin.id == mine.id } }
  }

  @Test("R3 R4 R5: with no connection words wait and can be taken back, and a file is refused with the draft kept")
  func offline() async throws {
    mac.bulletins([])
    let model = try await opened(try await mac.signedIn())
    mac.goOffline()
    try await until { try await model.desk.door.isOffline() }
    try await write(model, "On its way")
    model.send()
    try await until { try await cards(model).first?.bulletin.state == .waiting }
    model.takeBack(try #require(try await cards(model).first).bulletin)
    try await until { try await cards(model).isEmpty }

    model.add([try pdf(pages: 1)])
    try await until { model.box?.canPost == true }
    model.send()
    try await until { model.box?.says.contains("A file needs a connection.") == true }
    #expect(model.box?.files.count == 1 && model.isWriting)
  }

  @Test("Q8 Q9 Q12 Q13 T5 T6: a PDF becomes pages with pictures, and what can't be used is refused by itself")
  func files() async throws {
    let model = try await opened(try await PageInWindow.demoDesk(mac))
    let word = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).docx")
    try Data("PK".utf8).write(to: word)
    model.add([try pdf(pages: 2, name: "Unit_2_Reading"), word])
    try await until { model.box?.isReading == false && model.box?.says == "Save it as a PDF first." }
    #expect(model.box?.files.map(\.name) == ["Unit 2 Reading"] && model.box?.files.map(\.pages) == ["2 Pages"])
    model.send()
    try await until { try await cards(model).contains { $0.files.first?.name == "PDF · Unit 2 Reading" } }
    let card = try #require(try await cards(model).first { $0.files.first?.name == "PDF · Unit 2 Reading" })
    let data = try #require(await model.data(card, card.files[0], page: 1))
    #expect(NSImage(data: data) != nil)
  }

  @Test("W1 W3 W4 W5: who has not seen it, and Remind for all or for the names picked")
  func seen() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    // By itself: the student list has the same names.
    let page = PageInWindow(desk, showing: BulletinsPage(desk: desk, classId: try #require(desk.classId)))
    defer { page.close() }
    try await page.shows("Lab safety form")
    let rules = try await page.bulletinsRules()
    let one = try #require(
      rules.feed.sections.flatMap(\.cards).map(\.bulletin).first { $0.seen?.notSeen.isEmpty == false })
    let classId = try #require(page.desk.classId)
    let who = try #require(try await page.desk.door.whoHasSeen(classId, id: one.id))
    page.desk.bulletinAsked = .seen(one.id)
    try await page.shows(Labels.notSeenYet)
    try await page.shows(try #require(who.notSeen.last).name)
    let first = try #require(who.notSeen.first)
    try page.spoken.press(first.name)
    try await page.shows("Remind 1 Student")
    try page.spoken.press("Remind 1 Student")
    try await page.shows(Labels.reminded)
  }

  private func pdf(pages: Int, name: String = UUID().uuidString) throws -> URL {
    let folder = URL.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let url = folder.appending(path: "\(name).pdf")
    var box = CGRect(x: 0, y: 0, width: 612, height: 792)
    let context = try #require(CGContext(url as CFURL, mediaBox: &box, nil))
    for _ in 0..<pages {
      context.beginPDFPage(nil)
      context.fill(CGRect(x: 72, y: 72, width: 100, height: 100))
      context.endPDFPage()
    }
    context.closePDF()
    return url
  }
}
