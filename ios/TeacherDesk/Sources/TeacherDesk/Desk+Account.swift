import Foundation
import TeacherKit

/// Signing in, signing out and Demo Mode. The data layer says what signing out would lose, and this asks before it goes.
extension Desk {
  /// Signing out would lose this. `card` is where the teacher was going.
  struct Leaving: Equatable {
    let isDemo: Bool
    let lost: String
    let card: SignInSteps.Card
    /// All that would be lost has been said. If not, going on asks about the rest.
    let isAll: Bool
  }

  private static let didNotOpen =
    "FullVision couldn't open your account. Try again in a minute. If it keeps happening, email colin.brown04@gmail.com."

  var isDemo: Bool { account.state == .demo }

  /// Takes a teacher who has just signed in to their classes, or gives the words for why it couldn't. They are signed in
  /// for good only once in: closing the app at the question about a deleted account asks it again next time.
  func enter(_ session: TeacherSession) async -> String? {
    guard phase == .signIn, account.state == .signedOut else { return nil }
    account.signedIn(session, kept: false)
    do {
      let door = try await restart()
      restoring = try await door.readDeletionDay()
      if restoring == nil { await goIn(door) }
      return nil
    } catch {
      account.signOutHere()
      return Self.didNotOpen
    }
  }

  private func goIn(_ door: Door) async {
    if case .signedIn(let session) = account.state {
      if session.userID != lastTeacher { (place, reportTyped) = (.page(.dashboard), "") }
      lastTeacher = session.userID
      isReporting = !reportTyped.isEmpty
    }
    account.keep()
    phase = .opening
    await show(door)
  }

  /// Restore Account's answer: the account is kept and its classes open, or it stays set to be deleted.
  func answerRestore(_ isKept: Bool) async {
    restoring = nil
    guard isKept else {
      steps.show(.signIn, news: "Account deletion left in place. Sign in again within 30 days to restore it.")
      account.signOutHere()
      return
    }
    do {
      try await door.restoreAccount()
      await goIn(door)
    } catch {
      steps.show(.signIn, problem: Self.didNotOpen)
      account.signOutHere()
    }
  }

  func startDemo() async {
    guard phase == .signIn, account.state == .signedOut else { return }
    account.startDemo()
    (place, reportTyped) = (.page(.dashboard), "")
    phase = .opening
    await open()
  }

  /// Signs out, or leaves Demo Mode, for the sign-in screen. What would be lost is asked about first: notes begun, unless
  /// `losingNotes`, then changes not sent, unless `isForced`.
  func leave(for card: SignInSteps.Card = .signIn, losingNotes: Bool = false, isForced: Bool = false) async {
    guard !isLeaving else { return }
    isLeaving = true
    defer { isLeaving = false }
    if !losingNotes, !isForced, store.has(Observing.begun) {
      let lost = "An observation you started hasn’t been added yet. If you leave now, it will be lost."
      leaving = Leaving(isDemo: isDemo, lost: lost, card: card, isAll: false)
      return
    }
    if !losingNotes, !isForced, (try? await door.hasUnsaved()) == true {
      let lost = "What you typed isn’t saved yet. If you leave now, it will be lost."
      leaving = Leaving(isDemo: isDemo, lost: lost, card: card, isAll: false)
      return
    }
    let (door, left, wasDemo) = (door, store, isDemo)  // Signing out changes all three.
    await finish()
    do {
      if let lost = try await door.signOut(isForced) {
        leaving = Leaving(isDemo: isDemo, lost: lost, card: card, isAll: true)
        return
      }
    } catch Engine.Failure.stopped {
      return  // The server ended the session first.
    } catch  where !isForced {
      let lost =
        "FullVision couldn’t check for changes that haven’t reached the server yet. Any there are will be lost."
      leaving = Leaving(isDemo: isDemo, lost: lost, card: card, isAll: true)
      return
    } catch {}
    if !wasDemo { lastTeacher = nil }
    account.signOutHere()
    _ = try? await restart(wiping: left)
    empty()
    steps = SignInSteps(self, card: card)
    phase = .signIn
  }

  /// While a new email waits for its link, which opens in a browser, a new token says whether it has been opened.
  func lookForNewEmail() async {
    guard let waiting = try? await door.readAccount()?.newEmail, !waiting.isEmpty else { return }
    _ = await account.refresh()
  }

  func heard(_ news: Account.News) async {
    switch news {
    case .refreshed: await tellRefreshed()
    case .ended: await end()
    }
  }

  /// The server has ended the session. The classes kept on this Mac go; changes not sent yet stay for when this teacher
  /// signs in again, and so do the page they were on and a report they were writing.
  private func end() async {
    await finish()
    guard case .signedIn(let session) = account.state, account.hasEnded, expired == nil else { return }
    if phase == .open, let writing, !writing.draft.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      expired = ExpiredSession(email: session.email, note: writing)
      return
    }
    await goOut()
  }

  /// To the sign-in screen, once the session has ended. `draft` is what was half typed, for Copy Draft.
  func goOut(leaving draft: String? = nil) async {
    guard case .signedIn(let session) = account.state, account.hasEnded else { return }
    phase = .opening
    lastTeacher = session.userID
    account.signOutHere()
    empty()
    steps = SignInSteps(self, email: session.email)
    steps.draft = draft
    steps.show(.signIn, problem: "Your session has ended. Sign in again to carry on. Nothing you saved is lost.")
    try? await restart().forgetClasses()
    phase = .signIn
  }
}

extension Desk {
  /// The app is quitting: the score still in its box is saved, and a grade on its way back goes now, as the web does when
  /// its page goes.
  public func quit() async {
    await finish()
    try? await door.sendHeld()
    try? await door.deleteForGood()
    try? await door.takeBackNow()
  }
}
