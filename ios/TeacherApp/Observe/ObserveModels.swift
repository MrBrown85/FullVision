import Foundation

/// A tag on an observation: its key and the words it shows.
struct ObsTag: Codable, Hashable {
  let key: String
  let label: String
}

/// One observation as the feed draws it (shared/obs-card.ts, parts): the data layer works out the name, "with …",
/// "Quoted in Report N" and the rest, and these are only what it gave back.
struct ObsCard: Decodable, Identifiable, Equatable {
  let id: String
  let sid: String
  let name: String
  let withText: String
  let quoted: String?
  let isPrivate: Bool
  let context: String
  let contextKey: String?
  let assessment: String
  let text: String
  let sentiment: String?
  let created: String
  let day: String
  let tags: [ObsTag]
  let followUps: Int

  var fromReflection: Bool { contextKey == "reflection" }
}

struct ObsFeed: Decodable, Equatable {
  var total = 0
  var cards: [ObsCard] = []
}

struct ObsStudent: Decodable, Identifiable, Hashable {
  let id: String
  let first: String
  let name: String
  let flagged: Bool
}

/// One thing to pick, and what is said beside it.
struct Choice: Decodable, Identifiable, Hashable {
  let id: String
  let title: String
  var detail: String?
}

struct ChoiceGroup: Decodable, Identifiable {
  let label: String
  let items: [Choice]
  var id: String { label }
}

/// The lists New Observation picks from.
struct ObsOptions: Decodable {
  var tags: [ChoiceGroup] = []
  var competencies: [ChoiceGroup] = []
  var assessments: [Choice] = []
  var contexts: [Choice] = []

  func tagLabel(_ key: String) -> String { tags.lazy.flatMap(\.items).first { $0.id == key }?.title ?? key }
}

/// A sentence starter: the teacher's own, most used first, or the six suggested when there are none.
struct Starter: Decodable, Identifiable, Equatable {
  let key: String
  let text: String
  let sentiment: String?
  let context: String?
  let dims: [String]
  let tags: [ObsTag]
  var id: String { key }
}

struct Starters: Decodable, Equatable {
  var suggested = true
  var items: [Starter] = []
}

/// What a new observation holds when it is saved.
struct ObsDraft: Codable {
  var students: [String] = []
  var text = ""
  var sentiment: String?
  var context: String?
  var tags: [String] = []
  var assessment: Linked?
  var competency: String?
  var saveStarter = false
  var starter: String?

  struct Linked: Codable {
    let id: String
    let title: String
  }
}

/// What Save on an opened observation changes. A kind or context taken off goes as null, not left out.
struct ObsChanges: Encodable {
  var text: String
  var sentiment: String?
  var context: String?
  var dims: [String]

  private enum Keys: String, CodingKey { case text, sentiment, context, dims }

  func encode(to encoder: Encoder) throws {
    var out = encoder.container(keyedBy: Keys.self)
    try out.encode(text, forKey: .text)
    try out.encode(sentiment, forKey: .sentiment)
    try out.encode(context, forKey: .context)
    try out.encode(dims, forKey: .dims)
  }
}

struct SweepTile: Decodable, Identifiable, Equatable {
  let id: String
  let name: String
  let full: String
  let done: Bool
  let skipped: Bool
}

struct SweepState: Decodable, Equatable {
  var order = "roster"
  var count = 0
  var tiles: [SweepTile] = []
  var next: String?
}

/// The four kinds of observation, in the order the phone page lists them (OBS_SENTIMENTS).
enum ObsKind {
  static let all = [("strength", "Strength"), ("growth", "Growth"), ("concern", "Concern"), ("note", "Note")]
}

func literal(_ value: some Encodable) -> String {
  (try? JSONEncoder().encode(value)).flatMap { String(bytes: $0, encoding: .utf8) } ?? "null"
}
