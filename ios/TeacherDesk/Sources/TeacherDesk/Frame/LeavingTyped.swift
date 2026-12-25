import SwiftUI
import TeacherKit

/// Words typed on a page and not saved: leaving it, quitting and signing out each ask first (app/useLeaving.ts).
extension Desk {
  /// Leave Anyway or Cancel, waited for.
  struct TypedQuestion: Identifiable {
    let id = UUID()
    let answer: (Bool) -> Void
  }

  /// `about` names what is typed. The data layer hears too: a sign-out asks it.
  func keepUnsaved(_ about: String, isKept: Bool) {
    guard isKept != unsaved.contains(about) else { return }
    if isKept { unsaved.insert(about) } else { unsaved.remove(about) }
    Task { try? await door.keepUnsaved(about, isKept: isKept) }
  }

  /// Whether what is typed may be lost. Asks when anything is.
  func mayLoseTyped() async -> Bool {
    guard !unsaved.isEmpty else { return true }
    guard askingTyped == nil else { return false }
    let goes = await withCheckedContinuation { done in
      askingTyped = TypedQuestion { done.resume(returning: $0) }
    }
    if goes { for about in unsaved { keepUnsaved(about, isKept: false) } }
    return goes
  }

  func answerTyped(_ goes: Bool) {
    let asked = askingTyped
    askingTyped = nil
    asked?.answer(goes)
  }

  /// The page left at `was` had words typed on it: the window goes back there, and asks.
  func hold(at was: Place) {
    let (to, asks) = (placed, mayLeave)
    mayLeave = { _ in }
    // At once, not through `place`: that asks Add Work first, and lands later.
    closeWork()
    placed = was
    mayLeave = asks
    Task { if await mayLoseTyped() { place = to } }
  }

  /// Whether the app may quit: files waiting on Add Work, and what is typed and not saved, would be lost.
  public func mayQuit() async -> Bool {
    guard await mayLeaveWork(), await mayLoseTyped() else { return false }
    guard let page = holding else { return true }
    return await page.mayQuit()
  }
  /// The app is quitting: the score still in its box is saved, and a grade on its way back goes now, as the web does when
  /// its page goes.
  public func quit() async {
    await finish()
    try? await door.sendHeld()
    try? await door.deleteForGood()
    try? await door.takeBackNow()
  }

  /// Quitting has something to ask first.
  public var asksToQuit: Bool { work != nil || !unsaved.isEmpty || holding?.asksToQuit == true }
}

/// A page with changes that only its own Save keeps, which asks in its own words before the app quits.
@MainActor
protocol HoldsQuitting: AnyObject {
  var asksToQuit: Bool { get }
  func mayQuit() async -> Bool
}

struct AsksTyped: ViewModifier {
  let desk: Desk

  func body(content: Content) -> some View {
    let isAsking = Binding {
      desk.askingTyped != nil
    } set: {
      if !$0 { desk.answerTyped(false) }
    }
    content.alert("Unsaved Changes", isPresented: isAsking) {
      Button("Leave Anyway", role: .destructive) { desk.answerTyped(true) }
      Button("Cancel", role: .cancel) { desk.answerTyped(false) }
    } message: {
      Text("What you typed isn’t saved yet. If you leave now, it will be lost.")
    }
  }
}
