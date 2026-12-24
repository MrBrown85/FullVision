import AppKit
import SwiftUI
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// The Observations page in a window. The test's `held` has the model of the visit on screen.
extension PageInWindow {
  final class Held { var model: ObservationsModel? }

  static func observations(_ desk: Desk, _ held: Held) -> PageInWindow {
    desk.place = .page(.observations)
    return PageInWindow(desk, showing: Spot { held.model = $0 })
  }

  static func observations(_ mac: OneMac, _ held: Held) async throws -> PageInWindow {
    observations(try await mac.signedIn(), held)
  }

  /// What the keyboard is on, by its name.
  var keyboardOn: String? {
    let part = spoken.window.accessibilityFocusedUIElement as? NSObject
    let name = NSSelectorFromString("accessibilityLabel")
    guard let part, part.responds(to: name) else { return nil }
    return part.perform(name)?.takeUnretainedValue() as? String
  }

  /// What the rules say of the open class now, with nothing uncovered.
  func rules(limit: Double = 50) async throws -> Rules.ObservationsPage {
    let none = Rules.NoteFilters(
      search: "", openConcerns: false, students: [], tags: [], types: [], contexts: [], date: nil, from: "", to: "")
    return try await desk.door.rules.readObservations(
      try #require(desk.classId), asked: Rules.FeedAsked(limit: limit, uncovered: [], filters: none))
  }
}

/// Where the page goes in the frame, until Observations/ObservationsPage.swift is filled in.
private struct Spot: View {
  let opened: (ObservationsModel) -> Void
  @Environment(Desk.self) private var desk

  var body: some View {
    if desk.place == .page(.observations), let classId = desk.classId {
      Visit(model: ObservationsModel(desk, classId), opened: opened).id(classId)
    }
  }

  private struct Visit: View {
    @State var model: ObservationsModel
    let opened: (ObservationsModel) -> Void

    var body: some View { ObservationsFeed(model: model).onAppear { opened(model) } }
  }
}
