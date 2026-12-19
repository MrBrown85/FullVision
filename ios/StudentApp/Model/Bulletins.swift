import FullVisionKit
import Foundation
import Observation
import StudentAPI

/// The bulletins of the class that is open, by the web page's rules (s/bulletins.ts): the list, what the student has
/// seen, and the one reaction they choose. Seen or a reaction that did not land is kept and sent at the next good
/// moment, and nothing is said about it.
@MainActor @Observable
final class Bulletins {
  enum Reaction: String, CaseIterable {
    case gotIt = "got_it"
    case done, question
    var label: String {
      switch self {
      case .gotIt: "Got It"
      case .done: "Done"
      case .question: "I Have a Question"
      }
    }
  }
  /// One bulletin in the feed, under what is drawn above it.
  struct Entry: Identifiable {
    let bulletin: Bulletin
    /// The first the student had not seen when the class was opened.
    let startsNew: Bool
    /// "Today", when it is its day's first.
    let day: String?
    var id: String { bulletin.id }
  }
  private struct Wish: Equatable { let word: Reaction? }

  /// Oldest first. nil until the server says.
  private(set) var list: [Bulletin]?
  /// The first ask did not land.
  private(set) var failed = false
  private(set) var hidden: Set<String>
  private var news: [String: Int] = [:]
  private var fresh: Set<String> = []
  private var told: Set<String> = []
  private var wishes: [String: Wish] = [:]

  @ObservationIgnored let pages: SharedPages
  @ObservationIgnored private let server: any StudentServer
  @ObservationIgnored private let me: SignedIn
  @ObservationIgnored private let device: UserDefaults?
  @ObservationIgnored private let ended: (Refusal) -> Void
  @ObservationIgnored private var waiting: Set<String> = []
  @ObservationIgnored private var telling: Task<Void, Never>?
  @ObservationIgnored private var sending: Set<String> = []
  @ObservationIgnored private var asks = 0
  @ObservationIgnored private var askedAt = Date.distantPast

  private static let hiddenKey = "hiddenReminders"

  /// `device`: where hidden reminders are kept; nil for Demo Mode, whose are gone at Sign Out.
  init(server: any StudentServer, me: SignedIn, device: UserDefaults?, ended: @escaping (Refusal) -> Void) {
    (self.server, self.me, self.device, self.ended) = (server, me, device, ended)
    hidden = Set(device?.stringArray(forKey: Self.hiddenKey) ?? [])
    pages = SharedPages(
      fetch: { try await server.file($0) }, ask: { (try? await server.bulletinPages($0, me)) ?? [] })
  }

  static func forget(_ device: UserDefaults) { device.removeObject(forKey: hiddenKey) }

  // MARK: The list

  func read(olderThan seconds: TimeInterval = 0, now: Date = Date()) async {
    guard now.timeIntervalSince(askedAt) >= seconds else { return }
    askedAt = now
    asks += 1
    let mine = asks
    do throws(Refusal) {
      let reply = try await server.bulletins(me)
      guard mine == asks else { return }
      show(reply)
    } catch {
      guard mine == asks else { return }
      if !end(error) { failed = list == nil }
    }
  }

  private func show(_ reply: BulletinsReply) {
    // A kind this app does not draw yet is left out.
    let known = reply.bulletins.filter { ["announcement", "reminder"].contains($0.kind) }
    failed = false
    news = Dictionary(reply.new.map { ($0.enrollment_id, $0.count) }) { a, _ in a }
    fresh.formUnion(known.filter { $0.seen_at == nil }.map(\.id))
    list = known
    waiting.formIntersection(known.filter { $0.seen_at == nil }.map(\.id))
    let reacting = Set(known.filter(\.reactions_on).map(\.id))
    wishes = wishes.filter { reacting.contains($0.key) }
    tryAgain()
  }

  func feed(today: Day = .today) -> [Entry] {
    var day = ""
    var newShown = false
    return (list ?? []).map { bulletin in
      let heading = Day(bulletin.posted_at).map { Self.heading($0, today) } ?? ""
      let startsNew = !newShown && fresh.contains(bulletin.id)
      defer { (day, newShown) = (heading, newShown || startsNew) }
      return Entry(bulletin: bulletin, startsNew: startsNew, day: heading.isEmpty || heading == day ? nil : heading)
    }
  }

  /// "Today", "Yesterday", "Tuesday" in the last week, else "Fri, Dec 4".
  static func heading(_ day: Day, _ today: Day) -> String {
    switch today.days(from: day) {
    case 0: "Today"
    case 1: "Yesterday"
    case 2..<7: day.weekday
    default: day.withWeekday + (day.iso.prefix(4) == today.iso.prefix(4) ? "" : ", " + day.iso.prefix(4))
    }
  }

  // MARK: The reminder at the top

  /// Of those pinned and not hidden here, the one whose last day is soonest, then the newest.
  var reminder: Bulletin? {
    (list ?? []).filter { $0.kind == "reminder" && $0.pinned && !hidden.contains($0.id) }.min { a, b in
      let (x, y) = (a.pinned_until ?? "9999", b.pinned_until ?? "9999")
      return x == y ? (Day.moment(a.posted_at) ?? .distantPast) > (Day.moment(b.posted_at) ?? .distantPast) : x < y
    }
  }
  func hide(_ bulletin: Bulletin) {
    hidden.insert(bulletin.id)
    device?.set(Array(hidden), forKey: Self.hiddenKey)
  }

  // MARK: Seen

  func isSeen(_ bulletin: Bulletin) -> Bool { bulletin.seen_at != nil || told.contains(bulletin.id) }
  var newCount: Int { (list ?? []).count { !isSeen($0) } }
  func newCount(in enrollment: String) -> Int { enrollment == me.enrollment ? newCount : news[enrollment] ?? 0 }

  /// It stayed on screen long enough to be read. Ones seen together go in one call.
  func saw(_ bulletin: Bulletin) {
    guard !isSeen(bulletin) else { return }
    told.insert(bulletin.id)
    waiting.insert(bulletin.id)
    guard telling == nil else { return }
    telling = Task {
      try? await Task.sleep(for: .milliseconds(150))
      telling = nil
      await tell()
    }
  }

  private func tell() async {
    let ids = Array(waiting.prefix(100))
    guard !ids.isEmpty else { return }
    waiting.subtract(ids)
    do throws(Refusal) { try await server.sawBulletins(ids, me) } catch {
      if !end(error), !["bad_request", "other_student"].contains(error.code) { waiting.formUnion(ids) }
    }
  }

  // MARK: Reactions

  func reaction(to bulletin: Bulletin) -> Reaction? {
    if let wish = wishes[bulletin.id] { return wish.word }
    return bulletin.reaction.flatMap(Reaction.init(rawValue:))
  }
  /// One tap chooses; a tap on the one chosen takes it back.
  func react(_ word: Reaction, to bulletin: Bulletin) {
    wishes[bulletin.id] = Wish(word: reaction(to: bulletin) == word ? nil : word)
    Task { await send(bulletin.id) }
  }

  private func send(_ id: String) async {
    guard sending.insert(id).inserted else { return }
    defer { sending.remove(id) }
    // Changed again while it was on its way: the newest goes too.
    while let wish = wishes[id] {
      do throws(Refusal) {
        let landed = try await server.react(wish.word?.rawValue, to: id, me)
        if let at = list?.firstIndex(where: { $0.id == id }) { list?[at].reaction = landed }
        if wishes[id] == wish { wishes[id] = nil }
      } catch {
        if !end(error), ["reactions_off", "not_found", "bad_request", "other_student"].contains(error.code) {
          wishes[id] = nil
        }
        return
      }
    }
  }

  /// Back online, or the server answered: what did not land goes again.
  func tryAgain() {
    if !waiting.isEmpty { Task { await tell() } }
    for id in wishes.keys { Task { await send(id) } }
  }

  /// Here, not_found is one bulletin and never the class.
  private func end(_ refusal: Refusal) -> Bool {
    guard refusal.endsSession, refusal.code != "not_found" else { return false }
    ended(refusal)
    return true
  }
}
