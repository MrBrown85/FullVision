import Foundation
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// What a page last showed is on its next visit's screen before that visit's own answer: never another class's, another
/// teacher's, or a private note's words.
@MainActor @Suite(.inTime)
struct LastAnswersTests {
  private let mac: OneMac

  init() throws { mac = try OneMac() }

  private func opened() async throws -> Desk {
    let desk = try mac.desk()
    await desk.open()
    await desk.startDemo()
    return desk
  }

  private func kept(_ desk: Desk, _ classId: Door.ClassId) -> [Bool] {
    [
      AssignmentsModel(desk, classId).page != nil, ObservationsModel(desk, classId).shown != nil,
      desk.pages.last(Rules.BulletinsPage.self, in: classId) != nil,
    ]
  }

  @Test func eachPageStartsOnItsOwnClassAndOnNothingAfterSigningOut() async throws {
    let desk = try await opened()
    let classId = try #require(desk.classId)
    try await AssignmentsModel(desk, classId).read()
    try await ObservationsModel(desk, classId).read()
    try await BulletinsModel(desk, classId).read()
    #expect(kept(desk, classId) == [true, true, true])
    #expect(kept(desk, Door.ClassId(rawValue: "sci8b")) == [false, false, false])
    await desk.leave()
    await desk.startDemo()
    #expect(desk.classId == classId)
    #expect(kept(desk, classId) == [false, false, false])
  }

  @Test func aPrivateNoteUncoveredOnOneVisitIsCoveredOnTheNext() async throws {
    let desk = try await opened()
    let classId = try #require(desk.classId)
    let first = ObservationsModel(desk, classId)
    try await first.read()
    let card = try #require(first.cards.first { $0.isCovered })
    first.acts.toggle(card)
    try await first.read()
    #expect(first.cards.first { $0.key == card.key }?.isCovered == false)
    let next = ObservationsModel(desk, classId)
    #expect(next.cards.first { $0.key == card.key }?.isCovered == true)
  }
}
