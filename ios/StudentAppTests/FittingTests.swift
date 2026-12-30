import SwiftUI
import Testing

@testable import StudentApp

/// A save. What is sent is what the box shows: quiz answers, reflections, notes and the student number at sign-in are
/// all typed into a Fitting. Found by hand on Dec 30 2026, on a busy Mac: the box showed 1234567 and less was sent.
@MainActor @Suite struct FittingTests {
  /// What a screen keeps, and the binding its text box types into.
  @Observable final class Page {
    var text = ""
    @ObservationIgnored var box: Binding<String>?
  }
  private struct Screen: View {
    @Bindable var page: Page
    var body: some View {
      Fitting(most: 10, text: $page.text) { box in
        page.box = box
        return TextField("", text: box)
      }
    }
  }

  private func show(_ page: Page) throws -> UIWindow {
    let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
    let window = UIWindow(windowScene: scene)
    window.rootViewController = UIHostingController(rootView: Screen(page: page))
    window.isHidden = false
    window.layoutIfNeeded()
    return window
  }

  /// Each letter is kept as it is typed, before the screen is drawn again, so a busy phone can't lose the last ones.
  @Test func eachLetterIsKeptAsItIsTyped() async throws {
    let page = Page()
    let window = try show(page)
    defer { window.isHidden = true }
    for typed in ["1", "12", "123", "1234"] {
      try #require(page.box).wrappedValue = typed
      #expect(page.text == typed)
    }
    try await until { page.box?.wrappedValue == "1234" }
    #expect(page.text == "1234")
  }

  /// A letter typed and taken back before the screen is drawn again is taken back in what is kept too.
  @Test func aLetterTakenBackAtOnceIsNotKept() async throws {
    let page = Page()
    let window = try show(page)
    defer { window.isHidden = true }
    for typed in ["1", "12", "1"] { try #require(page.box).wrappedValue = typed }
    #expect(page.text == "1")
    try await until { page.box?.wrappedValue == "1" }
    #expect(page.text == "1" && page.box?.wrappedValue == "1")
  }

  /// Past what the server takes, the box and what is kept both stop at the same place.
  @Test func pastTheMostTheBoxAndWhatIsKeptStopTogether() async throws {
    let page = Page()
    let window = try show(page)
    defer { window.isHidden = true }
    try #require(page.box).wrappedValue = "12345678901234"
    #expect(page.text == "1234567890")
    try await until { page.box?.wrappedValue == "1234567890" }
    #expect(page.box?.wrappedValue == "1234567890")
  }

  /// An answer restored, or a starter added, shows in the box over what was typed.
  @Test func whatIsChangedFromElsewhereShowsInTheBox() async throws {
    let page = Page()
    let window = try show(page)
    defer { window.isHidden = true }
    try #require(page.box).wrappedValue = "typed"
    try await until { page.text == "typed" }
    page.text = "restored"
    try await until { page.box?.wrappedValue == "restored" }
    #expect(page.box?.wrappedValue == "restored" && page.text == "restored")
  }
}
