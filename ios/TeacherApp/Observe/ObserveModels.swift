import Foundation

/// One thing to pick, and what is said beside it.
struct Choice: Identifiable, Hashable {
  let id: String
  let title: String
  var detail: String?
}

struct ChoiceGroup: Identifiable {
  let label: String
  let items: [Choice]
  var id: String { label }
}
