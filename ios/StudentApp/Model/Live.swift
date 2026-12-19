import ActivityKit
import Foundation

/// Starts, moves on and ends the Live Activities (Live/Activities.swift), each held by its id. None in tests, or when
/// the student turned them off for FullVision.
enum Live {
  static var allowed: Bool { !Outside.testing && ActivityAuthorizationInfo().areActivitiesEnabled }

  static func sending(_ title: String, pages: Int) -> String? {
    guard allowed else { return nil }
    let state = SendingAttributes.ContentState(up: 0, pages: pages, done: false, waiting: false)
    return try? Activity.request(
      attributes: SendingAttributes(title: title), content: .init(state: state, staleDate: nil)
    )
    .id
  }

  static func move(_ id: String?, up: Int, waiting: Bool = false) {
    guard let id else { return }
    Task {
      guard let activity = Activity<SendingAttributes>.activities.first(where: { $0.id == id }) else { return }
      var state = activity.content.state
      (state.up, state.waiting) = (up, waiting)
      await activity.update(.init(state: state, staleDate: nil))
    }
  }

  /// Handed In stays a few seconds; anything else goes now.
  static func end(_ id: String?, done: Bool) {
    guard let id else { return }
    Task {
      guard let activity = Activity<SendingAttributes>.activities.first(where: { $0.id == id }) else { return }
      var state = activity.content.state
      (state.done, state.up, state.waiting) = (done, done ? state.pages : state.up, false)
      let after: ActivityUIDismissalPolicy = done ? .after(Date().addingTimeInterval(8)) : .immediate
      await activity.end(.init(state: state, staleDate: nil), dismissalPolicy: after)
    }
  }

  static func recording(_ piece: RecordingAttributes, at seconds: TimeInterval) -> String? {
    guard allowed else { return nil }
    let state = RecordingAttributes.ContentState(from: Date().addingTimeInterval(-seconds), seconds: seconds)
    return try? Activity.request(attributes: piece, content: .init(state: state, staleDate: nil)).id
  }

  static func clock(_ id: String?, running: Bool, at seconds: TimeInterval) {
    guard let id else { return }
    let state = RecordingAttributes.ContentState(
      from: running ? Date().addingTimeInterval(-seconds) : nil, seconds: seconds)
    Task {
      guard let activity = Activity<RecordingAttributes>.activities.first(where: { $0.id == id }) else { return }
      await activity.update(.init(state: state, staleDate: nil))
    }
  }

  static func end(_ id: String?) {
    guard let id else { return }
    Task {
      guard let activity = Activity<RecordingAttributes>.activities.first(where: { $0.id == id }) else { return }
      await activity.end(nil, dismissalPolicy: .immediate)
    }
  }
}
