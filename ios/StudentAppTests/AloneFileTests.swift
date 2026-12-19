import StudentAPI
import Testing
import UIKit

@testable import StudentApp

/// A PowerPoint or Excel file handed in as it is (Colin, Dec 19 2026: "they don't need to convert to anything").
@MainActor @Suite struct AloneFileTests {
  private let slides = AloneFile(name: "Volcanoes.pptx", kind: AloneFile.kinds[0], data: Data(repeating: 7, count: 900))

  private func signedIn(revising: Bool = false) async -> (FakeServer, Session) {
    let server = FakeServer(revising: revising)
    let session = Session(
      live: server, store: FakeStore(), outbox: Outbox(folder: .temporaryDirectory.appending(path: UUID().uuidString)))
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return (server, session)
  }

  private func open(_ session: Session, _ title: String, _ way: Way = .new) throws -> HandIn {
    session.handIns?.open(try #require(session.page?.pieces.first { $0.title == title }), way)
    return try #require(session.handIns?.showing)
  }

  @Test func aPowerPointFileGoesInAsItIsAndThePieceSaysHandedIn() async throws {
    let (server, session) = await signedIn()
    let handIn = try open(session, "Science Fair Proposal")
    handIn.choose(slides)
    #expect(handIn.alone == slides && handIn.hasSomething)
    handIn.note = "My slides."
    await handIn.go()
    guard case .done = handIn.step else { Issue.record("\(handIn.step) \(handIn.message ?? "")"); return }
    let asked = try #require(await server.alones.first)
    #expect(asked.kind == "pptx" && asked.bytes == 900 && asked.note == "My slides." && asked.way == .new)
    #expect(await server.alonePuts[asked.request] == 900)
    #expect(
      await server.asked.contains("put-file application/vnd.openxmlformats-officedocument.presentationml.presentation"))
    #expect(try #require(session.page?.pieces.first { $0.title == "Science Fair Proposal" }).stand == .handedIn)
  }

  @Test func onlyOnItsOwnAndNeverAsARevision() async throws {
    let (_, session) = await signedIn()
    let handIn = try open(session, "Science Fair Proposal")
    handIn.choose(slides, alongside: true)
    #expect(handIn.alone == nil && handIn.message?.hasPrefix("Hand in your PowerPoint file on its own") == true)
    let big = AloneFile(name: "Big.xlsx", kind: AloneFile.kinds[2], data: Data(count: AloneFile.most + 1))
    handIn.choose(big)
    #expect(
      handIn.alone == nil
        && handIn.message == "That file is bigger than 20 MB. Save it as a PDF and choose that instead.")
    #expect(
      slides.cant(way: .revision, with: false)
        == "A revision can’t be a PowerPoint file. Save it as a PDF and choose that.")
    #expect(big.cant(way: .revision, with: false)?.contains("bigger") == true)
    #expect(AloneFile.kind(of: URL(filePath: "/x/Budget.XLSX"))?.app == "Excel")
    #expect(AloneFile.kind(of: URL(filePath: "/x/Notes.docx")) == nil)
    #expect(AloneFile.types.count == 6)
  }
}
