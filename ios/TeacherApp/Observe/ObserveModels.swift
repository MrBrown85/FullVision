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
  let kindLabel: String?
  let quotedNote: String?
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
  /// The web's displayNameFirst.
  let first: String
  let name: String
  /// The web's avatar colour ("#1565c0") and initials (MComponents.avatarColor, avatarInitials).
  let color: String
  let initials: String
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
  let kindLabel: String?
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

  var isEmpty: Bool {
    students.isEmpty && text.isEmpty && sentiment == nil && context == nil && tags.isEmpty && assessment == nil
      && competency == nil && !saveStarter
  }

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
  let first: String
  let done: Bool
  let skipped: Bool
}

struct SweepState: Decodable, Equatable {
  var order = "roster"
  var heading = ""
  var ending = ""
  var count = 0
  var tiles: [SweepTile] = []
  var next: String?
}

/// What one save did, student by student.
struct ObsSaved: Decodable, Equatable {
  struct One: Decodable, Equatable {
    let sid: String
    let id: String
  }

  var saved: [One] = []
  /// One new id for each student asked for; otherwise some were saved and the rest were not.
  var complete = false
  /// The starter made for these words, so asking again does not make it twice.
  var starter: String?
  /// The web's words for what went wrong, and whether it was an error thrown (the web says nothing then in New Observation).
  var problem: String?
  var thrown = false
  var ids: [String] { saved.map(\.id) }
}

/// A string as JavaScript text (one escaper for the app: `Teacher.quote`).
func quote(_ text: String?) -> String { text.map(Teacher.quote) ?? "null" }

/// Any value as JavaScript, through the same escaper.
func parsed(_ value: some Encodable) -> String {
  let text = (try? JSONEncoder().encode(value)).flatMap { String(bytes: $0, encoding: .utf8) } ?? "null"
  return "JSON.parse(\(Teacher.quote(text)))"
}
