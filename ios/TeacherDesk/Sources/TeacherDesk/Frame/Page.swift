/// The six pages, in the page switcher's order.
enum Page: String, CaseIterable, Identifiable {
  case dashboard, assignments, bulletins, observations, gradebook, reporting

  var id: Self { self }
  var name: String { rawValue.capitalized }
  /// Its address in today's FullVision.
  var path: String { self == .reporting ? "/reports" : "/" + rawValue }
}
