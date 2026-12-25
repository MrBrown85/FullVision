import SwiftUI
import TeacherKit

/// Words typed on a page and not saved: leaving it, quitting and signing out each ask first (app/useLeaving.ts).
extension Desk {
  /// Leave Anyway or Cancel, waited for.
  struct TypedQuestion: Identifiable {
    let id = UUID()
    var title = "Unsaved Changes"
    var words = "What you typed isn’t saved yet. If you leave now, it will be lost."
    var yes = "Leave Anyway"
    var no = "Cancel"
    let answer: (Bool) -> Void
  }

  /// `about` names what is typed. The data layer hears too: a sign-out asks it.
  func keepUnsaved(_ about: String, isKept: Bool) {
    guard isKept != unsaved.contains(about) else { return }
    if isKept { unsaved.insert(about) } else { unsaved.remove(about) }
    Task { try? await door.keepUnsaved(about, isKept: isKept) }
  }

  /// Whether what is typed may be lost: `about`, or with nil anything at all. Asks when there is any.
  func mayLoseTyped(_ about: String? = nil) async -> Bool {
    let lost = unsaved.filter { about == nil ? $0 != Self.terms : $0 == about }
    guard !lost.isEmpty else { return true }
    guard askingTyped == nil else { return false }
    let goes = await withCheckedContinuation { done in
      askingTyped = TypedQuestion { done.resume(returning: $0) }
    }
    if goes { for about in lost { keepUnsaved(about, isKept: false) } }
    return goes
  }

  /// Reporting Terms typed and not saved. They wait through every page and class, so only quitting and signing out lose
  /// them.
  static let terms = "reporting-terms"

  func keepTerms() {
    keepUnsaved(Self.terms, isKept: classSettings.terms.values.contains(where: \.isChanged))
  }

  /// In the Grading tab's words.
  private func mayLoseTerms() async -> Bool {
    guard unsaved.contains(Self.terms) else { return true }
    guard askingTyped == nil else { return false }
    typealias Labels = Rules.ClassSettingsLabels
    let goes = await withCheckedContinuation { done in
      askingTyped = TypedQuestion(
        title: Labels.discardTitle, words: "", yes: Labels.discard, no: Labels.keepEditing
      ) { done.resume(returning: $0) }
    }
    if goes {
      classSettings.terms = [:]
      keepTerms()
    }
    return goes
  }

  func answerTyped(_ goes: Bool) {
    let asked = askingTyped
    askingTyped = nil
    asked?.answer(goes)
  }

  /// The page left at `was` had words typed on it: the window goes back there, and asks.
  func hold(at was: Place, for about: String) {
    let (to, asks) = (placed, mayLeave)
    mayLeave = { _ in }
    // At once, not through `place`: that asks Add Work first, and lands later.
    closeWork()
    placed = was
    mayLeave = asks
    Task { if await mayLoseTyped(about) { place = to } }
  }

  /// Whether the app may quit: files waiting on Add Work, and what is typed and not saved, would be lost.
  public func mayQuit() async -> Bool {
    guard await mayLeaveWork(), await mayLoseTyped() else { return false }
    if let page = holding, await !page.mayQuit() { return false }
    return await mayLoseTerms()
  }
  /// The app is quitting: the score still in its box is saved, and a grade on its way back goes now, as the web does when
  /// its page goes.
  public func quit() async {
    (isQuitting, lastKept) = (true, .now)
    defer { isQuitting = false }
    await finish()
    try? await door.sendHeld()
    try? await door.deleteForGood()
    try? await door.takeBackNow()
  }

  /// Quitting has kept nothing more for three seconds: it is done but for what waits on the server, or it is stuck.
  public var hasStoppedKeeping: Bool { lastKept.duration(to: .now) > .seconds(3) }

  /// Quitting has something to ask first.
  public var asksToQuit: Bool { work != nil || !unsaved.isEmpty || holding?.asksToQuit == true }
}

/// One report of one class.
struct ReportPlace: Hashable {
  let classId: Door.ClassId
  let report: Double
}

extension Desk {
  /// Keeps a report's unsaved comments, as the web page does for as long as FullVision is open
  /// (features/print-reports/web/commentDrafts.ts). Signing out and quitting ask while there are any.
  func keep(_ drafts: [Rules.CommentDraft], of classId: Door.ClassId, report: Double) {
    let place = ReportPlace(classId: classId, report: report)
    guard reportsKept.drafts[place] ?? [] != drafts else { return }
    reportsKept.drafts[place] = drafts.isEmpty ? nil : drafts
    keepUnsaved("report-comment", isKept: !reportsKept.drafts.isEmpty)
  }

  func drafts(of classId: Door.ClassId) -> [KeptDrafts] {
    reportsKept.drafts.filter { $0.key.classId == classId }.map { KeptDrafts(report: $0.key.report, drafts: $0.value) }
  }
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
    content.asks(desk.askingTyped?.title ?? "", isPresented: isAsking, presenting: desk.askingTyped) { asked in
      Button(asked.yes, role: .destructive) { desk.answerTyped(true) }
      Button(asked.no, role: .cancel) { desk.answerTyped(false) }
    } message: { asked in
      if !asked.words.isEmpty { Text(asked.words) }
    }
  }
}
