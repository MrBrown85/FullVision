import Foundation
import Testing

@testable import StudentApp

@MainActor @Suite struct BackgroundRefreshTests {
  @Test func aRefreshReadsTheOpenClassAndEveryOtherClassTheWidgetsShow() async throws {
    let folder = URL.temporaryDirectory.appending(path: "Glance-" + UUID().uuidString)
    let server = FakeServer()
    let session = Session(live: server, store: FakeStore(), outside: Outside(folder: folder))
    let entry = CardEntry(adding: false)
    entry.typed = "p3r8 wdk4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    let second = CardEntry(adding: true)
    second.typed = "P3R8WDK5"
    await second.open(session)
    second.birthday = DemoServer.birthday.date
    await second.confirm(session)
    let open = try #require(session.page?.enrollment)
    let other = try #require(session.page?.reply.classes.first { $0.enrollment_id != open }?.enrollment_id)
    Glance(enrollment: other, course: "Stale", items: []).write(to: folder)
    let before = await server.asked.count { $0 == "page" }

    await session.refreshInBackground()

    #expect(await server.asked.count { $0 == "page" } == before + 2)
    let kept = Dictionary(uniqueKeysWithValues: Glance.all(in: folder).map { ($0.enrollment, $0) })
    #expect(kept[open] != nil && kept[other]?.course != "Stale")
    #expect(session.page?.enrollment == open)
  }
}
