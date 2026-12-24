import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// A page whose read goes wrong, and what the teacher had open on it.
@MainActor
struct PageReadsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test func whatIsOpenIsStillOpenOnceAReadWorksAgain() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let server = Server()
    let page = PageInWindow(desk, showing: OnePage(desk: desk, server: server))
    defer { page.close() }
    try await page.shows("Open the Card")
    try page.spoken.press("Open the Card")
    try await page.shows("The card is open")
    server.isDown = true
    try await desk.door.showTerm(PageInWindow.studentClass, term: nil)
    try await page.shows(Rules.StudentLabels.failed)
    #expect(!page.has("The card is open") && !page.spoken.canPress("Open the Card"))
    server.isDown = false
    try page.spoken.press(Shared.tryAgain)
    try await page.shows("The card is open")
    #expect(page.spoken.canPress("Open the Card") && !page.has(Rules.StudentLabels.failed))
  }

  private final class Server { var isDown = false }

  private struct OnePage: View {
    let desk: Desk
    let server: Server
    @State private var isOpen = false

    var body: some View {
      VStack {
        Button("Open the Card") { isOpen = true }
        if isOpen { Text("The card is open") }
      }
      .reads(desk.version) { if server.isDown { throw CocoaError(.fileReadUnknown) } }
    }
  }
}
