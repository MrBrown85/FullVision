import Foundation
import Testing
import UIKit

@testable import StudentApp

/// Share into FullVision: the app lists the pieces that take photos or PDFs; the share sheet puts files on one; the app
/// puts them into that piece's Check and Hand In, and nothing is sent until the student sends it.
@MainActor @Suite struct ShareTests {
  private let shelf = Shelf(folder: .temporaryDirectory.appending(path: UUID().uuidString))

  private func signIn() async -> (Session, FakeServer) {
    let server = FakeServer()
    let session = Session(
      live: server, store: FakeStore(), outbox: Outbox(folder: .temporaryDirectory.appending(path: UUID().uuidString)),
      shelf: shelf)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    return (session, server)
  }

  @Test func sharedPhotosWaitInTheirPiecesHandIn() async throws {
    let (session, server) = await signIn()
    // Work that takes photos or PDFs and can take more: the poster's group sent it, and Add a Page is open.
    let listed = shelf.pieces()
    #expect(listed.map(\.title) == ["Science Fair Proposal", "Disease Research Poster"])
    let fair = try #require(listed.first)
    #expect(fair.course == "Science 8" && fair.photos && fair.files && fair.due.hasPrefix("Due "))

    let tray = shelf.tray()
    let picture = UIGraphicsImageRenderer(size: CGSize(width: 85, height: 110)).jpegData(withCompressionQuality: 0.8) {
      $0.fill(CGRect(x: 0, y: 0, width: 85, height: 110))
    }
    try picture.write(to: tray.appending(path: "00.image"))
    try picture.write(to: tray.appending(path: "01.image"))
    try shelf.put(tray, on: fair)
    #expect(shelf.waiting(for: fair.enrollment).count == 1)

    await session.pickUpShared()
    let handIn = try #require(session.handIns?.showing)
    #expect(handIn.piece == fair.id && handIn.pages.count == 2 && handIn.step == .check)
    #expect(session.section == .assignments && session.bringUp == fair.id)
    #expect(shelf.waiting(for: fair.enrollment).isEmpty)
    #expect(await !server.asked.contains { $0.hasPrefix("start") })
  }

  @Test func signingOutClearsTheShelf() async {
    let (session, _) = await signIn()
    #expect(!shelf.pieces().isEmpty)
    session.signOut()
    #expect(shelf.pieces().isEmpty)
  }
}
