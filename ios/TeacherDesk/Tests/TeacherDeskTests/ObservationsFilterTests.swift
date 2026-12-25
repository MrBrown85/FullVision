import AppKit
import Foundation
import SwiftUI
import TeacherKitTesting
import Testing

@testable import TeacherDesk
@testable import TeacherKit

/// Search over the Observations feed never finds a private note by words that are covered.
@MainActor @Suite(.inTime)
struct ObservationsFilterTests {
  private let mac: OneMac
  init() throws { mac = try OneMac() }

  /// Waits for the feed to be read with what is now chosen.
  private func settled(_ model: ObservationsModel, _ isSo: @escaping (Rules.NoteFilters) -> Bool) async throws {
    try await until { isSo(model.filters) }
    try await model.read()
  }

  // A search can't be used to learn what a covered note says.
  @Test func aCoveredNoteIsNotFoundByItsWords() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    let secret = try #require(model.cards.first { $0.isCovered })
    model.acts.toggle(secret)
    try await model.read()
    let words = try #require(model.cards.first { $0.key == secret.key }).text
    #expect(!words.isEmpty)
    model.search = words
    try await model.read()
    #expect(model.cards.contains { $0.key == secret.key })
    model.acts.toggle(secret)
    try await model.read()
    #expect(!model.cards.contains { $0.key == secret.key })
  }

  // A private note hidden again is no longer found by its words.
  @Test func aNoteHiddenAgainIsNotFoundByItsWords() async throws {
    let (page, model) = try await PageInWindow.filtering(mac)
    defer { page.close() }
    model.flipConcerns()
    try await settled(model) { $0.openConcerns }
    let secret = try #require(model.cards.first)
    model.acts.toggle(secret)
    try await model.read()
    model.search = try #require(model.cards.first { $0.key == secret.key }).text
    try await model.read()
    #expect(model.cards.contains { $0.key == secret.key })
    model.acts.toggle(secret)
    try await until { !model.cards.contains { $0.key == secret.key } }
  }
}
