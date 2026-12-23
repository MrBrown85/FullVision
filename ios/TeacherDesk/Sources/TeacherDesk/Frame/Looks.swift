/// Looks taken at something that changes, each asked for before the last has come back. They are numbered in the order
/// they start, and one that comes back after a newer one has been taken is out of date.
struct Looks {
  private var started = 0
  private var taken = 0

  /// A new look's number.
  mutating func start() -> Int {
    started += 1
    return started
  }

  /// Whether a look that has come back still stands. False once a newer one has been taken.
  mutating func take(_ look: Int) -> Bool {
    guard look > taken else { return false }
    taken = look
    return true
  }
}
