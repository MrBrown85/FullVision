import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Class Settings' Reporting Terms on the Mac: nothing is saved until Save Terms, and what is typed is kept
/// (docs/plans/class-settings-parity.md, Reporting Terms).
@MainActor @Suite(.inTime)
struct ClassTermsTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  @Test("Terms typed are kept while away, dropped by Cancel, and saved only by Save Terms")
  func termsWaitForSave() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let model = TermsModel(desk, classId, SettingsTalk())
    try await model.read()
    let saved = try #require(model.from?.saved)
    #expect(model.tab?.tiles.count == saved.count)
    model.change { try await $0.editTerms($1) }
    model.change { try await $0.typeTerm($1, at: 0, field: .name, typed: "Fall") }
    await model.settled()

    // Another tab, and back.
    let back = TermsModel(desk, classId, SettingsTalk())
    try await back.read()
    #expect(back.draft?.terms.first?.name == "Fall" && back.tab?.canSave == true)
    #expect(try await desk.door.rules.readTermsFrom(classId).saved == saved)
    back.cancel()
    try await until { back.draft?.isChanged == false }
    #expect(back.draft?.terms.first?.name == saved.first?.name)

    back.change { try await $0.typeTerm($1, at: 0, field: .name, typed: "Fall") }
    // A name moves no grade, so it asks nothing.
    await back.save()
    #expect(back.talk.asked == nil && back.said.isEmpty)
    #expect(try await desk.door.rules.readTermsFrom(classId).saved.first?.name == "Fall")
    #expect(back.draft?.isChanged == false && desk.classSettings.terms[classId] == nil)
  }

  @Test("Quitting asks about terms typed in any class, and Keep Editing keeps them")
  func quittingAsksAboutTerms() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let model = TermsModel(desk, classId, SettingsTalk())
    try await model.read()
    let saved = try #require(model.from?.saved)
    #expect(!desk.asksToQuit)
    model.change { try await $0.typeTerm($1, at: 0, field: .name, typed: "Fall") }
    await model.settled()
    // On another page: the terms wait, and only quitting would lose them.
    desk.place = .page(.gradebook)
    let stays = Task { await desk.mayQuit() }
    try await until { desk.askingTyped != nil }
    desk.answerTyped(false)
    #expect(await stays.value == false && desk.classSettings.terms[classId]?.terms.first?.name == "Fall")
    let goes = Task { await desk.mayQuit() }
    try await until { desk.askingTyped != nil }
    desk.answerTyped(true)
    #expect(await goes.value && !desk.asksToQuit)
    #expect(try await desk.door.rules.readTermsFrom(classId).saved == saved)
  }

  @Test("A date that would move a grade asks first")
  func aDateAsks() async throws {
    let desk = try await PageInWindow.demoDesk(mac)
    let classId = try #require(desk.classId)
    let model = TermsModel(desk, classId, SettingsTalk())
    try await model.read()
    let saved = try #require(model.from?.saved)
    // The first report ends on its first day, before any work.
    model.change { try await $0.typeTerm($1, at: 0, field: .ends, typed: saved[0].starts) }
    await model.save()
    let asked = try #require(model.talk.asked)
    #expect(try await desk.door.rules.readTermsFrom(classId).saved == saved)
    await asked.yes()
    #expect(try await desk.door.rules.readTermsFrom(classId).saved.first?.ends == saved[0].starts)
  }
}
