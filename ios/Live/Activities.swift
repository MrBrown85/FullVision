import ActivityKit
import Foundation

/// Work going up, on the Lock Screen and in the Dynamic Island (Colin, Dec 19): "Sending 3 pages", then Handed In.
struct SendingAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var up: Int
    var pages: Int
    var done: Bool
    /// No connection: it goes by itself when there is one.
    var waiting: Bool
  }
  let title: String
}

/// A part being recorded: the clock against the teacher's aim, running on the Lock Screen while the phone is locked.
struct RecordingAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    /// Recording: when the clock read 0. nil while paused.
    var from: Date?
    /// Paused: the seconds on the clock.
    var seconds: TimeInterval
  }
  let title: String
  /// The teacher's aim, in seconds, or 0.
  let aim: TimeInterval
}
