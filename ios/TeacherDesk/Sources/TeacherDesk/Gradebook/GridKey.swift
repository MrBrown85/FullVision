/// A key the grid was given, by the name the page rules know it by.
struct GridKey: Equatable {
  let name: String
  var shift = false

  /// What a number box takes.
  static let taken = Set("0123456789.-+eE")
}
