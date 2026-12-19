import Foundation
import StudentAPI

/// Demo Mode's group work, made up on the device and never sent, as the web page's is (s/feedback.ts, groupOf;
/// s/team-data-demo.ts). The Disease Research Poster is done One per Group: three in the group, and a group-mate's
/// 4 photos went in yesterday. On the Science Fair Proposal Cece can start a group, or join Noor and Sam's with
/// the code KTVM; HZPN is a group that is full.
extension DemoServer {
  static let teamLetters = Array("BCDFGHJKMNPQRSTVWXYZ")
  private static let classmates = [
    "demo-noor": "Noor Al-Rashid", "demo-sam": "Sam Blackwood", "demo-priya": "Priya Kaur",
    "demo-marcus": "Marcus Lee", "demo-amara": "Amara Osei", "demo-raj": "Raj Venkatesh",
  ]

  private func piece(titled title: String) throws(Refusal) -> String? {
    try samples().first?.assessments.first { $0.title == title }?.id
  }

  func groupWork(_ signedIn: SignedIn) throws(Refusal) -> GroupWorkReply {
    guard signedIn.enrollment == opened.first, let poster = try piece(titled: "Disease Research Poster") else {
      return GroupWorkReply(ok: true, assessments: [])
    }
    let mine = handed[poster]?.files.count ?? 0
    let yesterday = Calendar.current.date(byAdding: .day, value: -1, to: Date()) ?? Date()
    return GroupWorkReply(
      ok: true,
      assessments: [
        GroupWork(
          id: poster, members: 3, sent: true, pages: 4 + mine, you_sent: mine > 0,
          first_sent_at: yesterday.formatted(.iso8601))
      ])
  }

  func team(_ piece: String, _ change: TeamChange, _ signedIn: SignedIn) throws(Refusal) -> Team {
    guard signedIn.enrollment == opened.first, piece == (try self.piece(titled: "Science Fair Proposal")) else {
      throw Refusal(code: "not_allowed")
    }
    let me = signedIn.enrollment
    var team = teams[piece] ?? Team(state: .none, code: nil, members: [])
    let sent = handed[piece] != nil
    switch change {
    case .look: break
    case .start:
      guard team.state == .none else { throw Refusal(code: "already_in_group") }
      guard !sent else { throw Refusal(code: "already_sent") }
      let code = String((0..<4).map { _ in Self.teamLetters.randomElement()! })
      team = Team(state: .ok, code: code, members: [member(me, started: true)])
    case .join(let typed):
      guard team.state == .none else { throw Refusal(code: "already_in_group") }
      guard !sent else { throw Refusal(code: "already_sent") }
      joinTries = joinTries.filter { $0 > Date().addingTimeInterval(-3600) } + [Date()]
      guard joinTries.count <= 10 else { throw Refusal(code: "too_many_tries") }
      switch typed.uppercased().filter({ !" -".contains($0) }) {
      case "KTVM":
        team = Team(
          state: .ok, code: "KTVM",
          members: [member("demo-noor", started: true, minutes: 6), member("demo-sam", minutes: 4), member(me)])
      case "HZPN": throw Refusal(code: "full")
      default: throw Refusal(code: "wrong_code")
      }
    case .leave:
      guard team.state != .none else { throw Refusal(code: "not_in_group") }
      team = Team(state: .none, code: nil, members: [])
    case .remove(let who):
      guard team.members.contains(where: { $0.id == who }) else { throw Refusal(code: "not_in_group") }
      team.members.removeAll { $0.id == who }
    }
    teams[piece] = team
    team.can_start = team.state == .none && !sent
    team.needs_ok = false
    team.max = 4
    team.by_teacher = false
    team.already_sent = sent
    return team
  }

  private func member(_ id: String, started: Bool = false, minutes: Int = 0) -> TeamMember {
    TeamMember(
      id: id, name: Self.classmates[id] ?? "Cece Adeyemi",
      joined_at: Date().addingTimeInterval(Double(-minutes * 60)).formatted(.iso8601), started_it: started)
  }
}
