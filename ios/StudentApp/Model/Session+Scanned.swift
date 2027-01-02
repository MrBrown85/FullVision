import Foundation
import StudentAPI

/// A card read by the phone's own Camera, which opens the app from the card's address (fullvision.ca/s/#P3R8WDK4).
/// The website says so in /.well-known/apple-app-site-association (scripts/app-links.mjs).
extension Session {
  enum Scanned: Equatable {
    /// Nobody is signed in: the card's first screen opens it.
    case open(String)
    /// The signed-in student's card for a class that is not here yet: Add Card, with its code in.
    case add(String)
    /// Someone else's card, and their name. Two students never share a sign-in, so this one signs out first.
    case other(String, String)
    /// It won't open, and why. Nobody is signed out.
    case refused(String)
  }

  /// The code in a card's own address, and in no other.
  static func card(in url: URL) -> String? {
    guard url.scheme?.lowercased() == "https", url.host()?.lowercased() == "fullvision.ca",
      ["/s", "/s/"].contains(url.path(percentEncoded: false).lowercased()), let code = url.fragment()
    else { return nil }
    return CardEntry.scanned(code)
  }

  /// A student in the middle of something stays in it: what a scan puts up would close their quiz or recording.
  func scan(_ code: String) async {
    guard mustUpdate == nil, !isMaking else { return }
    if signedIn != nil || isLocked, page == nil { await resume() }
    guard !isLocked else { return }
    // A real card ends Demo Mode, where any code opens the sample.
    if demo != nil {
      leaveDemo()
      if signedIn != nil { signOut() }
    }
    guard let me = signedIn else { return scanned = .open(code) }
    await look(code, me)
  }

  /// Whose card it is, and for which class.
  private func look(_ code: String, _ me: SignedIn) async {
    do throws(Refusal) {
      let card = try await server.card(code)
      guard me == signedIn, !isMaking else { return }
      followed += 1
      // The server lets any card join a sign-in, so whose it is is looked at here.
      guard let page, card.student.first_name == firstName else {
        return scanned = .other(code, card.student.first_name)
      }
      let here = page.reply.classes.first {
        $0.course.name == card.course.name && ($0.course.block ?? "") == (card.course.block ?? "")
      }
      if let here { await switchClass(to: here.enrollment_id) } else { scanned = .add(code) }
    } catch {
      if me == signedIn, !isMaking { (followed, scanned) = (followed + 1, .refused(error.words)) }
    }
  }

  /// Sign Out, when someone else's card was scanned: then theirs opens.
  func signOutForScanned() {
    guard case .other(let code, _) = scanned else { return }
    signOut()
    scanned = .open(code)
  }
}
