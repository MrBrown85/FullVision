import Foundation
import FullVisionKit
import Observation
import StudentAPI

/// Work Together on one piece (s/team.ts, s/team-model.ts): the student's own group, started, or joined with its
/// four-letter code. Nobody is in a group but by their own act, and nothing here lists the class
/// (docs/decisions/2026-12-01-work-together-privacy.md). While the group's screen is open it is asked again every few
/// seconds, so a classmate who joins shows up.
@MainActor @Observable
final class TeamWork {
  /// One person in the group, as the screen lists them: the student first as You.
  struct Row: Identifiable {
    let id: String
    let name: String
    let when: String
    let isMe: Bool
  }

  private(set) var team: Team?
  /// A refusal, in plain words, shown where the student pressed.
  private(set) var message: String?
  private(set) var busy = false

  let piece: String
  @ObservationIgnored private let server: any StudentServer
  @ObservationIgnored private let me: SignedIn
  @ObservationIgnored private let ended: (Refusal) -> Void
  @ObservationIgnored private var watching: Task<Void, Never>?

  init(piece: String, server: any StudentServer, me: SignedIn, ended: @escaping (Refusal) -> Void) {
    (self.piece, self.server, self.me, self.ended) = (piece, server, me, ended)
  }

  static let codeLength = 4
  /// A code's letters: no vowels, and no I, O or L, so nobody misreads one (team-routes.ts, CODE_LETTERS).
  static let letters = Set("BCDFGHJKMNPQRSTVWXYZ")

  /// What the student typed, as a code: capitals, the code's letters only, four at most.
  static func clean(_ typed: String) -> String {
    String(typed.uppercased().filter(letters.contains).prefix(codeLength))
  }

  /// The block shows: the student can start a group, is in one, or the teacher said no. A teacher's own groups are not
  /// changed here.
  var offered: Bool {
    guard let team, team.by_teacher != true else { return false }
    return team.can_start == true || team.state != .none
  }
  var isIn: Bool { team?.state == .asking || team?.state == .ok }
  var asksFirst: Bool { team?.needs_ok == true }

  /// In Your Group · 3
  var heading: String { "In Your Group · \(team?.members.count ?? 0)" }
  /// KTVM · 3 People
  var summary: String {
    let n = team?.members.count ?? 0
    return (team?.code ?? "") + " · \(n) " + (n == 1 ? "Person" : "People")
  }
  var rows: [Row] {
    let all = (team?.members ?? []).map { m in
      let isMe = m.id == me.enrollment
      let joined = Day.moment(m.joined_at).map { "Joined " + Day.time($0) } ?? "Joined"
      return Row(
        id: m.id, name: isMe ? "You" : m.name ?? "", when: m.started_it == true ? "Started It" : joined, isMe: isMe)
    }
    return all.filter(\.isMe) + all.filter { !$0.isMe }
  }

  // MARK: Asking

  func load() async { await ask(.look, quiet: true) }
  func start() async { await ask(.start) }
  func join(_ code: String) async {
    guard Self.clean(code).count == Self.codeLength else { return }
    await ask(.join(Self.clean(code)))
  }
  func leave() async { await ask(.leave) }
  func remove(_ member: String) async { await ask(.remove(member)) }
  func clearMessage() { message = nil }

  private func ask(_ change: TeamChange, quiet: Bool = false) async {
    guard !busy else { return }
    busy = !quiet
    defer { busy = false }
    do throws(Refusal) {
      team = try await server.team(piece, change, me)
      message = nil
    } catch {
      if error.endsSession { return ended(error) }
      if !quiet { message = Self.words(error.code) }
    }
  }

  /// Asks again every 3 seconds while the group's screen is open (s/team.ts, POLL_MS).
  func watch() {
    watching?.cancel()
    watching = Task { [weak self] in
      while !Task.isCancelled {
        guard (try? await Task.sleep(for: .seconds(3))) != nil, let self else { return }
        await self.load()
      }
    }
  }
  func stopWatching() {
    watching?.cancel()
    watching = nil
  }

  /// A refusal as the web page says it (s/team-model.ts, MESSAGES).
  static func words(_ code: String) -> String {
    switch code {
    case "wrong_code": "That code doesn’t match a group on this assignment. Check the four letters and try again."
    case "full": "That group is full."
    case "closed": "This assignment is closed, so groups can’t be made or joined now."
    case "too_many_tries": "Too many tries. Wait a while, then try again."
    case "already_in_group": "You are already in a group on this assignment."
    case "not_allowed": "Your teacher hasn’t turned on groups for this assignment."
    case "already_sent": "This work is already handed in. Withdraw it first to work together."
    case "not_in_group": "You are not in that group any more."
    case "graded": "Your teacher has started grading this group’s work, so the group can’t change now."
    case "network": "Couldn’t reach FullVision. Check your internet and try again."
    default: "That didn’t work. Try again."
    }
  }
  /// The line under a group the teacher said no to.
  static let refused = "Your teacher said no to your group. Each of you keeps what you added yourself."
}
