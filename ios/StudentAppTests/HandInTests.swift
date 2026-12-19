import FullVisionKit
import ImageIO
import PDFKit
import StudentAPI
import Testing
import UIKit

@testable import StudentApp

private func picture(_ width: CGFloat, _ height: CGFloat) -> Data {
  let format = UIGraphicsImageRendererFormat()
  format.scale = 1
  return UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
    .jpegData(withCompressionQuality: 0.8) { $0.fill(CGRect(x: 0, y: 0, width: width / 2, height: height)) }
}

/// A signed-in student on the fake server, with an outbox of the test's own.
@MainActor private struct Desk {
  let server: FakeServer, store = FakeStore()
  let outbox = Outbox(folder: .temporaryDirectory.appending(path: UUID().uuidString))
  let session: Session

  init(revising: Bool = false) async {
    server = FakeServer(revising: revising)
    session = Session(live: server, store: store, outbox: outbox)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
  }
  func piece(_ title: String) throws -> Piece { try #require(session.page?.pieces.first { $0.title == title }) }
  func handIn(_ title: String, _ way: Way = .new, pages: Int) async throws -> HandIn {
    session.handIns?.open(try piece(title), way)
    let handIn = try #require(session.handIns?.showing)
    await handIn.add((0..<pages).map { picture(CGFloat(100 + $0), 100) })
    return handIn
  }
  func count(_ asked: String) async -> Int { await server.asked.filter { $0.hasPrefix(asked) }.count }
  var kept: [(Outbox.Kept, [WorkPage])] { outbox.waiting(store.kept?.enrollment ?? "") }
}

private let poster = "Disease Research Poster", fair = "Science Fair Proposal", lab = "Cell Microscope Lab"

@MainActor @Suite struct HandInTests {
  @Test func photosGoInAndTheCardSaysHandedInUntilItIsTakenBack() async throws {
    let desk = await Desk()
    #expect(desk.session.page?.comingUpCount == 2)
    let handIn = try await desk.handIn(fair, pages: 4)
    handIn.note = "Page 2 is the back."
    handIn.followed = "partly"
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step)"); return }
    #expect(await desk.server.sent.first?.pages.map(\.width) == [100, 101, 102, 103])
    #expect(await desk.server.sent.first?.note == "Page 2 is the back.")
    #expect(await desk.server.sent.first?.followed == "partly")
    #expect(await desk.count("put") == 8)
    #expect(await desk.count("finish 4") == 1)
    let piece = try desk.piece(fair)
    #expect(piece.stand == .handedIn && piece.work?.sent?.pages == 4)
    #expect(desk.session.page?.comingUpCount == 1 && desk.session.page?.comingUp.map(\.title).first == fair)
    #expect(desk.session.page?.listed.first?.title == fair && desk.kept.isEmpty)
    #expect(await desk.session.handIns?.unsend(piece) == nil)
    #expect(try desk.piece(fair).stand == .toDo)
  }

  @Test func aLostConnectionIsFinishedAfterTheAppIsOpenedAgainAsTheSameHandIn() async throws {
    let desk = await Desk()
    await desk.server.refuse("finish", "network")
    let handIn = try await desk.handIn(poster, pages: 2)
    await handIn.go()
    #expect(handIn.step == .waiting)
    #expect(
      desk.kept.count == 1 && desk.kept[0].1.map(\.jpeg) == handIn.pages.map(\.jpeg)
        && desk.kept[0].1.allSatisfy(\.isUp))
    await desk.server.refuse("finish", nil)
    let again = Session(live: desk.server, store: desk.store, outbox: desk.outbox)
    await again.resume()
    for _ in 0..<100 where again.page?.pieces.first(where: { $0.title == poster })?.stand != .handedIn {
      try await Task.sleep(for: .milliseconds(10))
    }
    #expect(again.page?.pieces.first { $0.title == poster }?.stand == .handedIn)
    let requests = await desk.server.sent.map(\.request)
    #expect(requests.count == 2 && Set(requests).count == 1)
    #expect(desk.kept.isEmpty && again.handIns?.all.isEmpty == true)
  }

  @Test func signOutLeavesNothingOnTheDevice() async throws {
    let desk = await Desk()
    await desk.server.refuse("start", "network")
    await (try await desk.handIn(poster, pages: 1)).go()
    #expect(desk.kept.count == 1 && !desk.outbox.isEmpty)
    desk.session.signOut()
    #expect(desk.outbox.isEmpty)
    #expect(!FileManager.default.fileExists(atPath: desk.outbox.folder.path) && desk.session.handIns == nil)
  }

  @Test func aPageThatWillNotGoIsNamedAndTakingItOutFinishesTheRest() async throws {
    let desk = await Desk()
    await desk.server.refusePut(0, "refused")
    let handIn = try await desk.handIn(poster, pages: 1)
    await handIn.go()
    #expect(handIn.step == .pageFailed(0))
    handIn.remove(handIn.pages[0])
    #expect(handIn.step == .check && !handIn.hasSomething)
    await handIn.add([picture(50, 50)])
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step)"); return }
  }

  @Test func aPageTheServerDoesNotHaveGoesAgain() async throws {
    let desk = await Desk()
    await desk.server.refuse("missing", "missing_pages")
    let handIn = try await desk.handIn(poster, pages: 2)
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step)"); return }
    #expect(await desk.count("put") == 6)
  }

  @Test func aPageAddedAfterAStartIsANewHandInAndOneTakenOutIsNot() async throws {
    let desk = await Desk()
    await desk.server.refuse("finish", "too_many")
    let handIn = try await desk.handIn(poster, pages: 2)
    await handIn.go()
    #expect(handIn.step == .check && handIn.message == "You’ve sent a lot this hour. Try again in 1 minute.")
    handIn.remove(handIn.pages[0])
    await handIn.go()
    await handIn.add([picture(50, 50)])
    await handIn.go()
    let requests = await desk.server.sent.map(\.request)
    #expect(requests[0] == requests[1] && requests[1] != requests[2])
  }

  @Test func whatTheServerRefusesIsSaidAndKeepsThePages() async throws {
    let desk = await Desk()
    for (code, words) in [
      ("not_found", "This one can’t take your work right now. Ask your teacher."),
      ("class_full", "Your class can’t take any more photos right now. Ask your teacher."),
    ] {
      await desk.server.refuse("start", code)
      let handIn = try await desk.handIn(poster, pages: 1)
      await handIn.go()
      #expect(handIn.step == .check && handIn.message == words && !handIn.pages.isEmpty && desk.session.page != nil)
    }
    await desk.server.refuse("start", "card_stopped")
    await desk.session.handIns?.showing?.go()
    #expect(desk.session.page == nil && desk.session.message == Refusal(code: "card_stopped").words)
  }

  @Test func photosWaitOnTheCardUntilTheStudentComesBackToIt() async throws {
    let desk = await Desk()
    let handIn = try await desk.handIn(poster, pages: 1)
    desk.session.handIns?.showing = nil
    let again = try await desk.handIn(poster, pages: 0)
    #expect(again === handIn)
    handIn.remove(handIn.pages[0])
    desk.session.handIns?.showing = nil
    #expect(desk.session.handIns?.all.isEmpty == true)
  }

  @Test func aRevisionGoesItsOwnWayAndKeepsTheFirstVersion() async throws {
    let desk = await Desk(revising: true)
    let piece = try desk.piece(lab)
    #expect(piece.stand == .revise && desk.session.page?.toDo.first?.title == lab && piece.hasFeedback)
    #expect(desk.session.page?.toRevise(piece) == ["Labelled Drawing"])
    #expect(Standing(piece, today: .today)?.word.hasPrefix("Revise by ") == true)
    let handIn = try await desk.handIn(lab, .revision, pages: 2)
    await handIn.go()
    #expect(await desk.server.sent.map(\.way) == [.revision])
    let after = try desk.piece(lab)
    #expect(after.stand == .handedIn && desk.session.page?.toDo.contains { $0.title == lab } == true)
    let own = try await desk.server.ownPages(after.id, try #require(desk.store.kept))
    #expect(own.map(\.version) == [1, 2, 2])
    #expect(await desk.session.handIns?.unsend(after) == nil)
    #expect(try desk.piece(lab).stand == .revise)
  }

  @Test func closedWorkGoesInOnPaper() throws {
    let page = try DemoClass.pages(.both, today: Day("2026-12-18")!)[0]
    let quick = try #require(page.pieces.first { $0.title == "Immune System Quick Check" })
    #expect(quick.isClosed && quick.closedWords == "Closed Dec 13" && !quick.takesWork && quick.isMissing)
    let takes = try #require(page.pieces.first { $0.title == fair }).takes
    #expect(takes.files && takes.photos && takes.writing)
  }

  @Test func thePageOpensWithNoHandInWhenTheServerDoesNotSayWhatItTakes() async throws {
    let desk = await Desk()
    await desk.server.refuse("work", "network")
    let again = Session(live: desk.server, store: desk.store, outbox: desk.outbox)
    await again.resume()
    #expect(again.page?.pieces.contains(where: \.takesWork) == false)
    await desk.server.refuse("work", nil)
    await again.lookAgain()
    #expect(again.page?.pieces.contains(where: \.takesWork) == true)
  }
}

@Suite struct WorkPageTests {
  @Test func aPhotoIsShrunkTurnedUprightAndSaysNothingOfWhereItWasTaken() throws {
    let data = NSMutableData()
    let image = try #require(UIImage(data: picture(4000, 3000))?.cgImage)
    let to = try #require(CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil))
    let gps = [kCGImagePropertyGPSLatitude: 49.1, kCGImagePropertyGPSLatitudeRef: "N"] as [CFString: Any]
    CGImageDestinationAddImage(
      to, image, [kCGImagePropertyOrientation: 6, kCGImagePropertyGPSDictionary: gps] as CFDictionary)
    #expect(CGImageDestinationFinalize(to))
    let page = try #require(WorkPage.photo(data as Data))
    #expect((page.width, page.height) == (1500, 2000) && page.from == "photo")
    #expect(page.jpeg.count <= WorkPage.aim)
    for jpeg in [page.jpeg, page.thumb] {
      let source = try #require(CGImageSourceCreateWithData(jpeg as CFData, nil))
      let said = try #require(CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any])
      #expect(said[kCGImagePropertyGPSDictionary] == nil && said[kCGImagePropertyOrientation] as? Int ?? 1 == 1)
    }
    #expect(UIImage(data: page.thumb)?.size == CGSize(width: 300, height: 400))
  }

  @Test func aPDFBecomesItsPages() throws {
    let pdf = try #require(HandoutFile.pdf(of: [picture(850, 1100), picture(1100, 850)]))
    let pages = try WorkPage.pages(ofFile: pdf)
    #expect(pages.map(\.from) == ["pdf", "pdf"] && pages.map(\.looksBlurry) == [false, false])
    #expect(pages.map { [$0.width, $0.height] } == [[1545, 2000], [2000, 1545]])
    let left = try #require(
      UIImage(data: pages[0].jpeg)?.cgImage?.cropping(to: CGRect(x: 100, y: 100, width: 1, height: 1)))
    let right = try #require(
      UIImage(data: pages[0].jpeg)?.cgImage?.cropping(to: CGRect(x: 1400, y: 100, width: 1, height: 1)))
    #expect(brightness(left) < 10 && brightness(right) > 245)
  }

  @Test func aPDFPageOnItsSideComesOutAsItIsRead() throws {
    let upright = try #require(HandoutFile.pdf(of: [picture(850, 1100)]))
    let pdf = try #require(PDFDocument(data: upright))
    pdf.page(at: 0)?.rotation = 90
    let sideways = try #require(pdf.dataRepresentation())
    let page = try WorkPage.pages(ofFile: sideways)[0]
    #expect(page.width == 2000 && page.height == 1545)
    // Black on the left, turned a quarter clockwise, is black on top.
    let image = try #require(UIImage(data: page.jpeg)?.cgImage)
    let top = try #require(image.cropping(to: CGRect(x: 1000, y: 100, width: 1, height: 1)))
    let bottom = try #require(image.cropping(to: CGRect(x: 1000, y: 1445, width: 1, height: 1)))
    #expect(brightness(top) < 10 && brightness(bottom) > 245)
  }

  @Test func whatCannotBeReadIsRefused() {
    #expect(throws: Unreadable.unsupported) { try WorkPage.pages(ofFile: Data("hello".utf8)) }
    #expect(throws: Unreadable.unsupported) { try WorkPage.pages(ofFile: Data("%PDF-1.7 hello".utf8)) }
    #expect(throws: Unreadable.tooLarge) {
      try WorkPage.pages(ofFile: Data("%PDF-".utf8) + Data(count: 21 * 1024 * 1024))
    }
  }

  @Test func aBlurryPhotoIsCalledBlurry() throws {
    let lines = UIGraphicsImageRenderer(size: CGSize(width: 600, height: 800)).jpegData(withCompressionQuality: 0.9) {
      context in
      UIColor.white.setFill()
      context.fill(CGRect(x: 0, y: 0, width: 600, height: 800))
      UIColor.black.setFill()
      for y in stride(from: 40, to: 800, by: 24) { context.fill(CGRect(x: 40, y: y, width: 500, height: 4)) }
    }
    #expect(try #require(WorkPage.photo(lines)).looksBlurry == false)
    let small = try #require(UIImage(data: lines)?.preparingThumbnail(of: CGSize(width: 30, height: 40)))
    let soft = UIGraphicsImageRenderer(size: CGSize(width: 600, height: 800)).jpegData(withCompressionQuality: 0.9) {
      _ in
      small.draw(in: CGRect(x: 0, y: 0, width: 600, height: 800))
    }
    #expect(try #require(WorkPage.photo(soft)).looksBlurry)
  }

  private func brightness(_ dot: CGImage) -> Int {
    var value: [UInt8] = [0]
    let context = CGContext(
      data: &value, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 1, space: CGColorSpaceCreateDeviceGray(),
      bitmapInfo: 0)
    context?.draw(dot, in: CGRect(x: 0, y: 0, width: 1, height: 1))
    return Int(value[0])
  }
}

@MainActor @Suite struct WritingTests {
  private let server = FakeServer()
  private func draft(revising: Bool = false) -> Writing {
    Writing(
      server: server, me: SignedIn(token: "t", enrollment: "e"), piece: "p", revising: revising,
      idle: .milliseconds(30),
      longest: .milliseconds(100))
  }
  private func saved(_ writing: Writing) async throws {
    for _ in 0..<200 where writing.isUnsaved || writing.status != .saved {
      try await Task.sleep(for: .milliseconds(10))
    }
  }

  @Test func whatIsTypedIsSavedAMomentAfterItStops() async throws {
    let writing = draft()
    await writing.open()
    for text in ["M", "My", "My lab\n\nIt\tworked\u{7}."] { writing.text = text }
    #expect(writing.isUnsaved)
    try await saved(writing)
    let saves = await server.saves
    #expect(saves == [WritingBody(plain: "My lab\n\nIt\tworked.")])
    #expect(saves[0].blocks.map { $0.c?.first?.x } == ["My lab", nil, "It    worked."])
    #expect(writing.rev == 1 && writing.hasWords)
  }

  @Test func formattingFromTheWebPageIsKeptAsItIs() async throws {
    let body = WritingBody(
      v: 1,
      blocks: [
        .init(t: "h1", c: [.init(x: "Lab")]), .init(t: "ol", items: [.init(c: [.init(x: "one", b: true)])]),
        .init(t: "table", rows: [[.init(c: [.init(x: "a")]), .init(c: [.init(x: "b")])]]),
      ])
    await server.setDraft(Draft(body: body, rev: 4))
    let writing = draft()
    await writing.open()
    #expect(writing.body == body && writing.rev == 4)
    #expect(writing.body.lines.map { String($0.characters) } == ["Lab", "1. one", "a  |  b"])
    await writing.save()
    #expect(await server.saves.isEmpty)
  }

  @Test func anotherDevicesWordsAreNeverSavedOver() async throws {
    await server.setDraft(Draft(body: WritingBody(plain: "one"), rev: 1))
    let writing = draft()
    await writing.open()
    await server.setDraft(Draft(body: WritingBody(plain: "theirs"), rev: 2))
    writing.text = "mine"
    await writing.save()
    #expect(writing.other?.rev == 2 && writing.text == "mine")
    await writing.keepThisOne()
    #expect(writing.other == nil && writing.rev == 3 && !writing.isUnsaved)
    await server.setDraft(Draft(body: WritingBody(plain: "theirs again"), rev: 9))
    writing.text = "mine again"
    await writing.save()
    writing.useTheOther()
    #expect(writing.text == "theirs again" && writing.rev == 9 && !writing.isUnsaved)
  }

  @Test func writingAloneIsHandedInAtTheDraftSavedLast() async throws {
    let desk = await Desk()
    let handIn = try await desk.handIn(poster, pages: 0)
    let writing = try #require(handIn.writing)
    for _ in 0..<100 where writing.status != .saved { try await Task.sleep(for: .milliseconds(10)) }
    #expect(!handIn.hasSomething)
    writing.text = "My poster is about measles."
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step) \(handIn.message ?? "")"); return }
    #expect(await desk.server.sent.map(\.draft) == [1])
    #expect(try desk.piece(poster).work?.sent?.writing == 27 && !writing.hasWords)
    let sent = await desk.session.handIns?.writing(try desk.piece(poster).id)
    #expect(sent?.plain == "My poster is about measles.")
  }

  @Test func aWordFilesWritingIsHandedInAndTheFileGoesToTheTeacher() async throws {
    let desk = await Desk()
    let handIn = try await desk.handIn(poster, pages: 0)
    let writing = try #require(handIn.writing)
    for _ in 0..<100 where writing.status != .saved { try await Task.sleep(for: .milliseconds(10)) }
    let lab = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "lab.docx")
    let word = try WordFile.read(Data(contentsOf: lab))
    writing.bringIn(word)
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step) \(handIn.message ?? "")"); return }
    for _ in 0..<100 where await desk.server.originals.isEmpty { try await Task.sleep(for: .milliseconds(10)) }
    #expect(await desk.server.originals.values.first == word.file.count)
    #expect(writing.original == nil)
  }

  @Test func writingThatWouldNotSaveIsNotHandedIn() async throws {
    let desk = await Desk()
    let handIn = try await desk.handIn(poster, pages: 1)
    let writing = try #require(handIn.writing)
    for _ in 0..<100 where writing.status != .saved { try await Task.sleep(for: .milliseconds(10)) }
    await desk.server.refuse("save", "network")
    writing.text = "Words"
    await handIn.go()
    #expect(handIn.step == .check && handIn.message == Refusal().words)
    #expect(await desk.server.sent.isEmpty)
  }
}
