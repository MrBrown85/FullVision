/// Reads of something that changes, each asked for before the last has come back. They are numbered in the order they
/// start, and one that comes back after a newer one has been taken is out of date.
struct ReadOrder {
  private var started = 0
  private var taken = 0

  /// A new read's number.
  mutating func start() -> Int {
    started += 1
    return started
  }

  /// Whether a read that has come back still stands. False once a newer one has been taken.
  mutating func take(_ read: Int) -> Bool {
    guard read > taken else { return false }
    taken = read
    return true
  }
}
