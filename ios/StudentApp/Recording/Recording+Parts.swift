import Foundation
import StudentAPI

/// Moving and splitting parts, who speaks in each, and a group's parts: the web page's Edit a Part and Your Recording for
/// a group (s/rec-edit-split.ts, s/rec-drag.ts, s/rec-group-model.ts, s/rec-group-who.ts).
extension Recording {
  /// More than one person records it.
  var isGroup: Bool { (rec?.members.count ?? 0) > 1 }

  /// A part someone else recorded after this student's newest part (s/rec-data-live.ts).
  func isNew(_ part: RecPart) -> Bool {
    guard let me = rec?.me, part.by != me else { return false }
    let newest = parts.filter { $0.by == me }.compactMap(\.at).max() ?? ""
    return (part.at ?? "") > newest
  }
  var newParts: [RecPart] { parts.filter(isNew) }

  /// "Jordan" from "Jordan Kim"; "You" for the student.
  func firstName(_ id: String?) -> String {
    guard let id else { return "" }
    if id == rec?.me { return "You" }
    let name = rec?.members.first { $0.id == id }?.name ?? ""
    return name.split(separator: " ").first.map(String.init) ?? name
  }
  func fullName(_ id: String) -> String {
    id == rec?.me ? "You" : rec?.members.first { $0.id == id }?.name ?? ""
  }

  /// "Jordan and Sam", "Jordan, Sam and 2 others".
  static func names(_ names: [String]) -> String {
    switch names.count {
    case 0: ""
    case 1: names[0]
    case 2: names[0] + " and " + names[1]
    case 3: names[0] + ", " + names[1] + " and " + names[2]
    default: names[0] + ", " + names[1] + " and \(names.count - 2) others"
    }
  }

  /// "Jordan Kim, You": everyone who speaks in a part, the recorder first.
  func speakers(_ part: RecPart) -> [String] {
    var ids = part.by.map { [$0] } ?? []
    for id in part.speakers where !ids.contains(id) { ids.append(id) }
    return ids
  }

  /// The banner over a group's parts: "3 New Parts from Sam, Ines and Ali", or nil.
  var newBanner: (title: String, from: String)? {
    let fresh = newParts
    guard !fresh.isEmpty else { return nil }
    var from: [String] = []
    for part in fresh where !from.contains(firstName(part.by)) { from.append(firstName(part.by)) }
    return (fresh.count == 1 ? "1 New Part" : "\(fresh.count) New Parts", Self.names(from))
  }

  /// Moves a part up or down one place.
  func move(_ part: RecPart, by steps: Int) async {
    guard let at = parts.firstIndex(where: { $0.id == part.id }) else { return }
    let to = at + steps
    guard parts.indices.contains(to) else { return }
    // Before the part now at the place it goes to; down one is before the one after that.
    let before = steps < 0 ? parts[to].id : (to + 1 < parts.count ? parts[to + 1].id : nil)
    await go { server, me throws(Refusal) in
      let order = try await server.recPartMove(part.id, before: before, me)
      self.order(order)
    }
  }

  private func order(_ ids: [String]) {
    guard let parts = rec?.parts else { return }
    let by = Dictionary(parts.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    let ordered = ids.compactMap { by[$0] }
    rec?.parts = ordered.count == parts.count ? ordered : parts
  }

  /// Splits a part at `at` ms into its file: two parts, the second unnamed.
  @discardableResult
  func split(_ part: RecPart, at: Int) async -> Bool {
    let request = UUID().uuidString.lowercased()
    return await go { server, me throws(Refusal) in
      let halves = try await server.recPartSplit(part.id, at: at, request: request, me)
      guard var parts = self.rec?.parts, let index = parts.firstIndex(where: { $0.id == part.id }) else { return }
      parts[index] = halves.part
      parts.insert(halves.second, at: index + 1)
      self.rec?.parts = parts
      self.order(halves.order)
    }
  }

  /// Who's Speaking: everyone ticked who talks in the part. The recorder always is.
  func setSpeakers(_ part: RecPart, _ ids: [String]) async {
    let all = speakers(RecPart(id: part.id, by: part.by, speakers: ids, keep: [], peaks: [], state: part.state))
    await go { server, me throws(Refusal) in
      let got = try await server.recPartUpdate(part.id, RecPatch(speakers: all), me)
      guard let at = self.rec?.parts.firstIndex(where: { $0.id == got.id }) else { return }
      self.rec?.parts[at] = got
    }
  }
}
