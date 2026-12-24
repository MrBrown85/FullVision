import AppKit
import CoreImage
import PDFKit
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Add Work for the Class on the Mac, in the sample class: whose each file is, that nothing is saved before Add Work is
/// pressed, and that what is deleted or left behind is asked about first.
@MainActor @Suite(.serialized)
struct AddWorkTests {
  private let mac: OneMac
  private let folder: URL
  init() throws {
    mac = try OneMac()
    folder = try Scratch.made()
  }

  /// Add Work on a piece of the sample class that has students with nothing in and one with photos of their own.
  private func opened() async throws -> (desk: Desk, model: AddWorkModel) { try await Self.opened(mac) }
  static func opened(_ mac: OneMac) async throws -> (desk: Desk, model: AddWorkModel) {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    desk.place = .page(.assignments)
    let work = try await desk.door.rules.readWorkPage(classId, asked: .nothing).list
    let lab = try #require((work.folders.flatMap(\.cards) + work.loose).first { $0.title == "Cell Microscope Lab" })
    desk.place = .addWork(lab.id)
    try await until { desk.work?.page?.rows.isEmpty == false }
    return (desk, try #require(desk.work))
  }

  private static func page(_ words: String) -> CGImage? {
    let size = CGSize(width: 612, height: 792)
    let context = CGContext(
      data: nil, width: 612, height: 792, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    context?.setFillColor(.white)
    context?.fill(CGRect(origin: .zero, size: size))
    if !words.isEmpty, let context {
      NSGraphicsContext.saveGraphicsState()
      NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
      for line in 0..<14 {
        (words as NSString).draw(
          at: CGPoint(x: 60, y: 720 - line * 44), withAttributes: [.font: NSFont.systemFont(ofSize: 30)])
      }
      NSGraphicsContext.restoreGraphicsState()
    }
    return context?.makeImage()
  }

  private func file(_ name: String, _ pages: [String]) throws -> URL { try Self.file(name, pages, in: folder) }
  static func file(_ name: String, _ pages: [String], in folder: URL) throws -> URL {
    let url = folder.appending(path: name)
    let images = try pages.map { try #require(page($0)) }
    if name.hasSuffix(".pdf") {
      let pdf = PDFDocument()
      for (at, image) in images.enumerated() {
        pdf.insert(try #require(PDFPage(image: NSImage(cgImage: image, size: .zero))), at: at)
      }
      try #require(pdf.dataRepresentation()).write(to: url)
    } else {
      try #require(NSBitmapImageRep(cgImage: images[0]).representation(using: .jpeg, properties: [:])).write(to: url)
    }
    return url
  }

  private func row(_ model: AddWorkModel, _ student: Door.StudentId) -> Rules.WorkRow? {
    model.page?.rows.first { $0.studentId == student }
  }

  private func settled(_ model: AddWorkModel) async throws {
    try await until { model.page?.reading.isEmpty == true && model.page?.rows.contains { $0.isReading } == false }
  }

  @Test func onlyACertainNameIsPlacedAndNothingIsSavedUntilAddWork() async throws {
    let (desk, model) = try await opened()
    let one = try #require(model.page?.rows.first { $0.own.alreadyIn == "Nothing in" })
    let before = try await desk.door.rules.readAddWorkShown()?.page.rows.map(\.own.alreadyIn)
    model.give([try file("\(one.name).jpg", ["Lab"]), try file("scan 4.jpg", ["Lab"])], to: nil)
    try await until { model.page?.waiting.count == 1 && row(model, one.studentId)?.own.files.count == 1 }
    try await settled(model)
    #expect(model.page?.waiting.first?.name == "scan 4.jpg")
    #expect(model.page?.rows.filter { !$0.own.files.isEmpty }.map(\.studentId) == [one.studentId])
    #expect(model.page?.rows.map(\.own.alreadyIn) == before)

    model.add()
    try await until { row(model, one.studentId)?.own.alreadyIn.hasPrefix("1 Photo") == true }
    // The one that waits is still here, and nobody else has anything new.
    #expect(model.page?.waiting.count == 1)
    let others = model.page?.rows.filter { $0.studentId != one.studentId }.map(\.own.alreadyIn)
    #expect(others == zip(model.page?.rows ?? [], before ?? []).filter { $0.0.studentId != one.studentId }.map(\.1))
  }

  // Cancel sends nothing, and the student's own photos stay.
  @Test func replacingAStudentsPhotosAsksFirst() async throws {
    let (_, model) = try await opened()
    let one = try #require(model.page?.rows.first { $0.own.alreadyIn.contains("Photo") })
    model.give([try file("page.jpg", ["New"])], to: one.studentId)
    try await until { row(model, one.studentId)?.own.choices.count == 3 }
    #expect(row(model, one.studentId)?.own.chosen == .add)
    model.act { try await $0.workChosen(one.studentId, forId: nil, choice: .replace) }
    try await until { row(model, one.studentId)?.own.chosen == .replace }
    model.add()
    try await until { model.talking.asked != nil }
    let asked = try #require(model.talking.asked)
    #expect(asked.ask.message.contains("can’t come back"))
    model.talking.answer(asked, Door.TalkAnswer(button: "cancel", on: [], picked: [:]))
    try await until { !model.isRunning }
    #expect(row(model, one.studentId)?.own.alreadyIn == one.own.alreadyIn)
    #expect(row(model, one.studentId)?.own.files.count == 1)
  }

  @Test func leavingWithFilesWaitingAsksHoweverItIsLeft() async throws {
    let (desk, model) = try await opened()
    model.give([try file("scan 9.jpg", ["Lab"])], to: nil)
    try await until { model.page?.waiting.count == 1 }
    desk.place = .page(.gradebook)
    try await until { model.leaving != nil }
    model.answer(try #require(model.leaving), false)
    try await Task.sleep(for: .milliseconds(200))
    #expect(desk.work === model && desk.place.isAddWork)
    desk.place = .page(.gradebook)
    try await until { model.leaving != nil }
    model.answer(try #require(model.leaving), true)
    try await until { desk.place == .page(.gradebook) }
    #expect(desk.work == nil)
    #expect(try await desk.door.hasUnsaved() == false)
  }

  // Straight after a file is given, before the page has heard of it.
  @Test func leavingBeforeAFileIsReadAsksToo() async throws {
    let (desk, model) = try await opened()
    model.give([try file("scan 9.jpg", ["Lab"])], to: nil)
    desk.place = .page(.gradebook)
    try await until { model.leaving != nil || desk.place == .page(.gradebook) }
    #expect(model.leaving?.message == "1 file is waiting.")
    #expect(desk.work === model && desk.place.isAddWork)
  }

  // The first one's file is still being read as it closes, and its close comes late.
  @Test func anotherAssessmentOpensWholeAndReadsItsOwnFiles() async throws {
    let (desk, model) = try await opened()
    let list = try await desk.door.rules.readWorkPage(model.classId, asked: .nothing).list
    let other = try #require(
      (list.folders.flatMap(\.cards) + list.loose).first { $0.title == "Light Refraction Lab" })
    model.give(try (1...30).map { try file("scan \($0).jpg", ["Lab"]) }, to: nil)
    desk.place = .addWork(other.id)
    try await until { model.leaving != nil }
    #expect(model.page?.reading.isEmpty == false)
    model.answer(try #require(model.leaving), true)
    try await until { desk.work != nil && desk.work !== model && desk.work?.page?.rows.isEmpty == false }
    let next = try #require(desk.work)
    #expect(next.assessmentId == other.id)
    next.give([try file("scan 9.jpg", ["Lab"])], to: nil)
    try await until { next.page?.waiting.map(\.name) == ["scan 9.jpg"] }
    try await settled(next)
    // However late the first one's close comes, it takes nothing from this one.
    await desk.closingWork?.value
    await next.read()
    #expect(next.page?.rows.isEmpty == false && next.page?.waiting.count == 1)
    #expect(try await desk.door.hasUnsaved())
  }

  // A pile of the class in one PDF: blank backs are left out, and each piece goes only to the student named on it.
  @Test func aScanIsCutAndEachNamedPieceGoesToItsOwnStudent() async throws {
    let (_, model) = try await opened()
    model.give([try file("pile.pdf", ["Ana", "", "Ben", "", "Cam", ""])], to: nil)
    try await until { model.shown?.scan?.split != nil }
    let split = { model.shown?.scan?.split }
    #expect(split()?.page.pieces.count == 3 && split()?.page.leftOut == 3)
    #expect(split()?.page.mayMatch == false)
    let two = try #require(model.page?.rows.filter { $0.own.alreadyIn == "Nothing in" }.prefix(2))
    try #require(two.count == 2)
    let rules = model.desk.door.rules
    // One student on two pieces stops the matching.
    _ = try await rules.nameChosen(0, studentId: two[0].studentId)
    _ = try await rules.nameChosen(2, studentId: two[0].studentId)
    await model.read()
    #expect(split()?.page.onTwo == 1 && split()?.page.mayMatch == false)
    _ = try await rules.nameChosen(2, studentId: two[1].studentId)
    await model.read()
    model.act { _ = try await $0.piecesMatched() }
    try await until { row(model, two[1].studentId)?.own.files.isEmpty == false }
    #expect(row(model, two[0].studentId)?.own.files.map(\.name) == ["Scan, page 1"])
    #expect(row(model, two[1].studentId)?.own.files.map(\.name) == ["Scan, page 5"])
    #expect(split()?.page.pieces.count == 1)  // The one with no name stays.

    let before = Dictionary(uniqueKeysWithValues: (model.page?.rows ?? []).map { ($0.studentId, $0.own.alreadyIn) })
    #expect(await model.leaveScanAnswering(true))
    model.add()
    try await until { model.shown?.isRunning == false && model.page?.done != nil }
    for row in model.page?.rows ?? [] {
      let isNamed = two.contains { $0.studentId == row.studentId }
      #expect(isNamed ? row.own.alreadyIn.hasPrefix("1 Photo") : row.own.alreadyIn == before[row.studentId])
    }
    #expect(model.page?.done?.grade.first?.studentIds == two.map(\.studentId))  // In the scan's own order.
  }

  // Cut again, each piece on screen is the pages it now has: a name must not go on pages the teacher can't see.
  @Test func piecesOnScreenAreTheOnesTheScanIsCutInto() async throws {
    let (desk, model) = try await opened()
    let page = PageInWindow(desk)
    defer { page.close() }
    model.split(try file("pile.pdf", ["Ana", "Ben", "Cam", "Dee"]))
    try await page.shows("Piece 2 · Page 2")
    model.split(.per, 2)
    try await page.shows("Piece 2 · Pages 3–4")
    #expect(page.has("Piece 1 · Pages 1–2") && !page.has("Piece 2 · Page 2") && !page.has("Piece 3"))
  }

  // A sticker's code is read whichever way up the page is, and a turned page is turned clockwise.
  @Test func aPagesCodeIsReadUpsideDownAndAPageTurnsClockwise() async throws {
    let filter = try #require(CIFilter(name: "CIQRCodeGenerator"))
    filter.setValue(Data("FVSABCDEFGH2345".utf8), forKey: "inputMessage")
    let code = try #require(filter.outputImage).transformed(by: CGAffineTransform(scaleX: 6, y: 6))
    let paper = CIImage(color: .white).cropped(to: CGRect(x: 0, y: 0, width: 800, height: 1000))
    let placed = code.transformed(by: CGAffineTransform(translationX: 60, y: 800)).composited(over: paper)
    let image = try #require(CIContext().createCGImage(placed, from: paper.extent))
    let jpeg = try #require(MadePages.jpeg(image, 0.9))
    #expect(WorkMaking.codes(on: jpeg) == [Rules.CodeSeen(text: "FVSABCDEFGH2345", isUpsideDown: false)])
    let half = try #require(WorkMaking.turned(jpeg, isHalf: true))
    #expect(WorkMaking.codes(on: half.picture) == [Rules.CodeSeen(text: "FVSABCDEFGH2345", isUpsideDown: true)])
    let quarter = try #require(WorkMaking.turned(jpeg, isHalf: false).flatMap { WorkMaking.image($0.picture) })
    #expect(quarter.width == 1000 && quarter.height == 800)
    // From the top left of the page to its top right.
    let corner = try #require(quarter.cropping(to: CGRect(x: 700, y: 0, width: 300, height: 300)))
    #expect(WorkMaking.codes(on: try #require(MadePages.jpeg(corner, 0.9))).count == 1)
  }
}

extension AddWorkModel {
  /// Closes the scan, and answers what it asks.
  fileprivate func leaveScanAnswering(_ yes: Bool) async -> Bool {
    async let left = leaveScan()
    try? await until { leaving != nil }
    if let leaving { answer(leaving, yes) }
    return await left
  }
}
