import Foundation
import StudentAPI
import Testing

@testable import StudentApp

/// Group work, as the web page has it (shared/student-view.ts, s/team-model.ts), in Demo Mode's class: the poster done
/// One per Group, and Work Together on the science fair proposal.
@MainActor @Suite struct GroupTests {
  private let server = FakeServer(), store = FakeStore()

  private func signIn(groups: Bool = false) async throws -> Session {
    if groups { await server.useGroups() }
    let session = Session(live: server, store: store)
    let entry = CardEntry(adding: false)
    entry.typed = "P3R8WDK4"
    await entry.open(session)
    entry.birthday = DemoServer.birthday.date
    await entry.confirm(session)
    _ = try #require(session.page)
    return session
  }
  private func piece(_ session: Session, _ title: String) throws -> Piece {
    try #require(session.page?.pieces.first { $0.title == title })
  }

  @Test func aGroupMatesHandInIsInForEveryoneAndSaysNoName() async throws {
    let session = try await signIn(groups: true)
    let poster = try piece(session, "Disease Research Poster")
    #expect(poster.stand == .handedIn && poster.work?.sent == nil)
    #expect(poster.group?.members == 3 && poster.group?.pages == 4 && poster.group?.you_sent == false)
    // A group of one is no group.
    let alone = ClassPage(
      reply: try #require(session.page?.reply), today: .today,
      isIn: WhatIsIn(
        groups: GroupWorkReply(ok: true, assessments: [GroupWork(id: poster.id, members: 1, sent: true, pages: 2)])))
    #expect(alone.piece(poster.id)?.group == nil && alone.piece(poster.id)?.stand != .handedIn)
  }

  @Test func aGroupPiecesPagesAreEveryMembersInTurn() async throws {
    let session = try await signIn(groups: true)
    let poster = try piece(session, "Disease Research Poster")
    let handIns = try #require(session.handIns)
    let pages = try #require(await handIns.pages(poster.id, group: poster.group != nil))
    #expect(pages.map(\.id) == ["mate-1", "mate-2"])
    #expect(await server.asked.contains("group-links"))
    // The first version of a revision is the student's own.
    _ = await handIns.pages(poster.id, version: 1, group: true)
    #expect(await server.asked.filter { $0 == "group-links" }.count == 1)
  }

  @Test func aCodeIsFourOfItsLettersInCapitals() {
    #expect(TeamWork.clean("k-t v m!x") == "KTVM")
    #expect(TeamWork.clean("aeiou lo") == "")
  }

  @Test func aStudentStartsAGroupJoinsOneAndLeaves() async throws {
    let session = try await signIn()
    let fair = try piece(session, "Science Fair Proposal")
    let team = try #require(session.handIns?.team(fair.id))
    await team.load()
    #expect(team.offered && !team.isIn && team.team?.can_start == true)

    await team.start()
    let code = try #require(team.team?.code)
    #expect(team.isIn && code.count == 4 && code.allSatisfy(TeamWork.letters.contains))
    #expect(team.rows.map(\.name) == ["You"] && team.rows.first?.when == "Started It")
    await team.leave()
    #expect(!team.isIn && team.team?.state == Team.statePayload.none)

    await team.join("ZZZZ")
    #expect(!team.isIn && team.message == TeamWork.words("wrong_code"))
    await team.join("hzpn")
    #expect(team.message == "That group is full.")
    await team.join("k t v m")
    #expect(team.isIn && team.message == nil && team.summary == "KTVM · 3 People")
    #expect(team.rows.map(\.name) == ["You", "Noor Al-Rashid", "Sam Blackwood"])
    #expect(team.heading == "In Your Group · 3")
    await team.remove("demo-sam")
    #expect(team.rows.count == 2)
    #expect(await server.teamChanges.last == .remove("demo-sam"))
  }
}
