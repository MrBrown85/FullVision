import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

private typealias Labels = Rules.BulletinsLabels

/// What becomes of a bulletin after it is posted (docs/plans/observations-bulletins-parity.md, P to W).
@MainActor
struct BulletinsOwedTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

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
  private func card(_ model: BulletinsModel, _ id: Door.BulletinId) async throws -> Rules.BulletinShown? {
    try await cards(model).first { $0.bulletin.id == id }
  }

  @Test("U3 V2 V3: an announcement is pinned and put back, and made a reminder with a link and work it is pinned")
  func pinsAndEdits() async throws {
    let model = try await opened(try await PageInWindow.demoDesk(mac))
    let one = try #require(try await cards(model).first { $0.bulletin.kind == .announcement && !$0.bulletin.isPinned })
    let id = one.bulletin.id
    model.pin(one.bulletin)
    try await until { try await card(model, id)?.bulletin.isPinned == true }
    #expect(model.shown?.feed.sections.first?.cards.contains { $0.bulletin.id == id } == true)
    model.pin(try #require(try await card(model, id)).bulletin)
    try await until { try await card(model, id)?.bulletin.isPinned == false }

    model.edit(id)
    try await until { model.box?.isEditing == true }
    let work = try #require(model.box?.work.first)
    model.write {
      $0.kind = .reminder
      ($0.hasLink, $0.link, $0.linkName, $0.workId) = (true, "https://example.ca/a", "The Guide", work.id)
    }
    try await until { model.box?.canPost == true }
    model.send()
    try await until { try await card(model, id)?.bulletin.kind == .reminder }
    var now = try #require(try await card(model, id)).bulletin
    #expect(now.isPinned && now.link?.name == "The Guide" && now.work?.id == work.id && now.words == one.bulletin.words)

    model.edit(id)
    try await until { model.box?.isEditing == true }
    model.write { $0.kind = .announcement }
    try await until { model.box?.canPost == true }
    model.send()
    try await until { try await card(model, id)?.bulletin.kind == .announcement }
    now = try #require(try await card(model, id)).bulletin
    #expect(!now.isPinned && now.work == nil)
  }

  @Test("V5: Remove on a file it has waits for Save, and Cancel keeps the file")
  func aFileStaysUntilSave() async throws {
    let model = try await opened(try await PageInWindow.demoDesk(mac))
    let one = try #require(try await cards(model).first { !$0.files.isEmpty })
    let id = one.bulletin.id
    model.edit(id)
    try await until { model.box?.files.isEmpty == false }
    model.remove(try #require(model.box?.files.first))
    try await until { model.box?.files.count == one.files.count - 1 }
    #expect(try await card(model, id)?.files.count == one.files.count)
    model.cancel()
    try await until { model.box?.isEditing == false }
    #expect(try await card(model, id)?.files.count == one.files.count)
  }

  @Test("U9: with no connection a pin shows at once, and one the server refuses goes back and says why")
  func aRefusedPinGoesBack() async throws {
    mac.bulletins([["body": "Bring a pen.", "pinned": false]])
    let model = try await opened(try await mac.signedIn())
    let one = try #require(try await cards(model).first).bulletin
    mac.goOffline()
    try await until { try await model.desk.door.isOffline() }
    model.pin(one)
    try await until { try await card(model, one.id)?.bulletin.isPinned == true }
    for name in ["edit_bulletin"] {
      mac.server.refuse(name, 400, #"{"code":"P0001","message":"Not allowed"}"#)
    }
    mac.goOffline(false)
    try await until { try await card(model, one.id)?.bulletin.isPinned == false }
    try await until {
      model.problems[one.id]?.isEmpty == false
        || model.shown?.feed.sections.first?.cards.first?.problem.isEmpty == false
    }
  }

  private func write(_ model: BulletinsModel, _ text: String) async throws {
    model.open()
    try await until { model.isWriting }
    model.write { $0.text = text }
    try await until { model.box?.canPost == true && model.box?.words.text == text }
  }

  @Test("R7 R9: one the server refuses comes back into an empty box, and waits under a box with words, over a quit too")
  func aRefusedPostComesBack() async throws {
    mac.bulletins([])
    let desk = try await mac.signedIn()
    let model = try await opened(desk)
    mac.server.refuse("post_bulletin", 400, #"{"code":"P0001","message":"Not allowed"}"#)
    try await write(model, "Bring a pen.")
    model.send()
    try await until {
      _ = try await cards(model)
      return model.words?.text == "Bring a pen." && model.box?.says.contains("wasn") == true
    }
    #expect(try await cards(model).isEmpty)

    mac.server.hold("post_bulletin")
    model.send()
    try await until { mac.server.count("post_bulletin") == 2 && model.box?.words.text.isEmpty == true }
    try await write(model, "Half")
    mac.server.letGo("post_bulletin")
    try await until {
      _ = try await cards(model)
      return model.box?.returned.count == 1
    }
    #expect(model.words?.text == "Half")
    await desk.quit()
    let again = try mac.desk()
    await again.open()
    let back = try await opened(again)
    try await until { back.box?.returned.count == 1 }
    back.dismiss(try #require(back.box?.returned.first).key)
    try await until { back.box?.returned.isEmpty == true }
  }

  @Test("P9: a bulletin goes to the open class and to no other")
  func goesToOneClass() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let id = try #require(desk.classId)
    let other = try #require(try await desk.door.duplicateClass(id, block: "").classId)
    let model = try await opened(desk)
    model.open()
    try await until { model.isWriting }
    model.write { $0.text = "Bring a pen." }
    try await until { model.box?.canPost == true }
    model.send()
    try await until { try await cards(model).contains { $0.bulletin.words == "Bring a pen." } }
    let there = try await desk.door.rules.readBulletinsPage(other)
    #expect(!there.feed.sections.flatMap(\.cards).contains { $0.bulletin.words == "Bring a pen." })
  }
}
