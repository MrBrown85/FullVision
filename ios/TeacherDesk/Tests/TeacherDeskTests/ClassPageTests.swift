import AppKit
import CoreImage
import PDFKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Student Page on the Mac: who sees what, and the cards that open a student's page
/// (docs/plans/class-settings-parity.md, Student Page).
@MainActor @Suite(.inTime)
struct ClassPageTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  private func opened() async throws -> StudentPageModel {
    let desk = try await PageInWindow.demoDesk(mac)
    let model = StudentPageModel(desk, try #require(desk.classId), SettingsTalk())
    model.came()
    try await model.read()
    if model.now?.switches.isOn == false {
      await model.change(.page, Door.PageChange(isOn: true, returns: nil))
      try await model.read()
    }
    #expect(model.now?.switches.isOn == true)
    return model
  }

  @Test("Turning the page off with drafts waiting asks, and changes nothing until yes")
  func draftsAsk() async throws {
    let model = try await opened()
    // How many wait is the server's to say.
    _ = try await model.desk.door.engine.call(
      "globalThis.FullVisionDoor = { ...FullVisionDoor, countDrafts: async () => 3 }")
    await model.change(.page, Door.PageChange(isOn: false, returns: nil))
    let asked = try #require(model.talk.asked)
    #expect(asked.asks.yes == Rules.ClassSettingsPageLabels.returnAndChange)
    try await model.read()
    #expect(model.now?.switches.isOn == true)
    await asked.yes()
    try await model.read()
    #expect(model.now?.switches.isOn == false)
  }

  @Test("A student's own choice hides their grade, and Undo puts back what each had")
  func seesTheirOwn() async throws {
    let model = try await opened()
    try await model.desk.door.askForOptions(model.classId)
    try await model.read()
    let two = try #require(model.now?.students.prefix(2).map(\.id))
    let before = model.now?.students
    model.change(two, Door.SeenChange(grade: .hide, isPaused: nil))
    try await until {
      try await model.read()
      return model.now?.students.prefix(2).allSatisfy { $0.grade == .hide && !$0.seesGrade } == true
    }
    await model.talk.told?.undo?()
    try await until {
      try await model.read()
      return model.now?.students == before
    }
  }

  @Test("Cards made are printed with a code that opens that student's page, and replacing one asks")
  func makesCards() async throws {
    let model = try await opened()
    let watching = Task { await model.watch() }
    defer { watching.cancel() }
    try await until { model.doing == .nothing && !model.hasFailed && model.held == nil }
    await model.readCards()
    try await model.read()
    let who = try #require(model.now?.students.first)
    var printed: [Rules.CardFaceNow] = []
    // Each press lands as the page looks at the cards again, which it does every minute.
    func looking() async {
      Task { await model.readCards() }
      while model.doing != .reading { await Task.yield() }
    }
    await looking()
    await model.make(.many, [who.id]) { printed = $0 }
    let asked = try #require(model.talk.asked)
    #expect(asked.isDanger && printed.isEmpty)
    await looking()
    await asked.yes()
    let face = try #require(printed.first)
    #expect(printed.count == 1 && face.name == who.name)
    let pdf = try #require(PDFDocument(data: PagesPaper.pdf(CardFace.pages(printed))))
    #expect(pdf.pageCount == 1)
    let page = try #require(pdf.page(at: 0))
    #expect(codes(on: try picture(page)) == [face.address])
  }

  @Test("A sheet has 80 stickers, each with the student's code")
  func printsStickers() async throws {
    let model = try await opened()
    let given = try await model.desk.door.rules.askForStickerPages(model.classId)
    let one = try #require(given.pages.first)
    #expect(given.refused.isEmpty && given.pages.count == model.now?.students.count)
    let pdf = try #require(PDFDocument(data: PagesPaper.pdf([StickerSheet(page: one, isPlain: false)])))
    let sheet = try picture(try #require(pdf.page(at: 0)))
    let dots = CGFloat(sheet.width) / 612
    // One sticker at a time, where StickerSheet puts it. Given all 80 at once the reader finds about eight of them, and
    // for one random code in a hundred none.
    let read = try (0..<80).map { at in
      let corner = CGPoint(x: 20.25 + CGFloat(at % 4) * 148.5, y: 36 + CGFloat(at / 4) * 36)
      let sticker = CGRect(x: corner.x * dots, y: corner.y * dots, width: 126 * dots, height: 36 * dots)
      return codes(on: try #require(sheet.cropping(to: sticker)))
    }
    #expect(read == Array(repeating: [one.text], count: 80))
  }

  /// A page as it prints.
  private func picture(_ page: PDFPage) throws -> CGImage {
    let picture = page.thumbnail(of: NSSize(width: 612 * 4, height: 792 * 4), for: .mediaBox)
    return try #require(picture.cgImage(forProposedRect: nil, context: nil, hints: nil))
  }

  /// The QR codes in a picture, read as a camera does.
  private func codes(on image: CGImage) -> [String] {
    let reader = CIDetector(
      ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])
    return (reader?.features(in: CIImage(cgImage: image)) ?? []).compactMap { ($0 as? CIQRCodeFeature)?.messageString }
  }
}
