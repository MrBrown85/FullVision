import FullVisionKit
import PDFKit
import StudentAPI
import Testing
import UIKit

@testable import StudentApp

@MainActor @Suite struct HandoutTests {
  private let server = FakeServer()
  private let handout = Resource(id: "h", kind: .pdf, title: "Lab 3/4: Guide", url: nil, page_count: 2)
  private var handouts: Handouts { Handouts(server: server, signedIn: SignedIn(token: "t", enrollment: "e")) }

  private func picture(_ width: CGFloat, _ height: CGFloat) -> Data {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    return UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
      .jpegData(withCompressionQuality: 0.8) { $0.fill(CGRect(x: 0, y: 0, width: width, height: height)) }
  }
  private func asked(_ text: String) async -> Int { await server.asked.filter { $0 == text }.count }

  @Test func itsPagesBecomeOnePDFInOrderAndInTheirOwnShapes() async throws {
    await server.keep([picture(850, 1100), picture(1100, 850)])
    let file = try #require(await handouts.file(handout))
    let pdf = try #require(PDFDocument(data: file.pdf))
    let sizes = (0..<pdf.pageCount).compactMap { pdf.page(at: $0)?.bounds(for: .mediaBox).size }
    #expect(sizes == [CGSize(width: 612, height: 792), CGSize(width: 792, height: 612)])
    #expect(file.name == "Lab 3 4 Guide.pdf")
  }

  @Test func theTeachersOwnPDFOpensWhenItWasKept() async throws {
    let original = try #require(HandoutFile.pdf(of: [picture(100, 100)]))
    await server.keep([picture(850, 1100)], original: original)
    #expect(await handouts.file(handout)?.pdf == original)
    await server.keep([picture(850, 1100)], original: Data("not a PDF".utf8))
    let file = try #require(await handouts.file(handout))
    #expect(PDFDocument(data: file.pdf)?.page(at: 0)?.bounds(for: .mediaBox).height == 792)
  }

  @Test func aMissingPageFailsTheWholeHandoutUntilItComes() async {
    let handouts = handouts
    await server.keep([picture(850, 1100), nil])
    #expect(await handouts.file(handout) == nil)
    #expect(await asked("file 1") == 2)
    await server.keep([picture(850, 1100), picture(850, 1100)])
    #expect(await handouts.file(handout) != nil)
    #expect(await asked("file 0") == 1)
  }

  @Test func aPageIsFetchedOnceForItsPreviewAndTheReader() async throws {
    let handouts = handouts
    await server.keep([picture(1700, 2200)])
    #expect(try #require(await handouts.preview(handout, 0)).size == CGSize(width: 720, height: 932))
    _ = await handouts.file(handout)
    _ = await handouts.file(handout)
    #expect(await asked("file 0") == 1)
  }

  @Test func demoModesHandoutsOpenAndGoWithTheSession() async throws {
    let session = Session(live: server, store: FakeStore())
    session.startDemo()
    let entry = CardEntry(adding: false)
    entry.typed = "anything1"
    await entry.open(session)
    await entry.confirm(session)
    let handouts = try #require(session.handouts)
    let all = try #require(session.page).pieces.flatMap { $0.assessment.resources ?? [] }
    #expect(all.count == 4)
    for handout in all {
      let file = try #require(await handouts.file(handout))
      #expect(PDFDocument(data: file.pdf)?.pageCount == handout.page_count)
    }
    session.signOut()
    #expect(session.handouts == nil)
    #expect(await server.asked.isEmpty)
  }

  @Test func aTextFileOrBookIsFetchedOnceAndKeepsTheCardsTitle() async throws {
    let handouts = handouts
    let text = Resource(id: "t", kind: .txt, title: "Reading Notes", url: nil, page_count: nil)
    await server.offer("t", .txt, Data("Caf\u{e9} au lait".utf8))
    let document = try #require(await handouts.document(text))
    #expect(document.text == "Caf\u{e9} au lait")
    #expect(document.title == "Reading Notes")
    _ = await handouts.document(text)
    #expect(await asked("handout-file") == 1)
    let book = Resource(id: "b", kind: .epub, title: "Unit 2: The Body", url: nil, page_count: nil)
    await server.offer("b", .epub, Data("PK".utf8))
    #expect(try #require(await handouts.document(book)).name == "Unit 2 The Body.epub")
  }
}
