/// A key the grid was given, by the name the page rules know it by.
struct GridKey: Equatable {
  let name: String
  var shift = false
  /// It is repeating under a finger, which makes it no other key.
  var isHeld = false

  static func == (one: GridKey, other: GridKey) -> Bool { one.name == other.name && one.shift == other.shift }

  /// What a number box takes.
  static let taken = Set("0123456789.-+eE")
}
