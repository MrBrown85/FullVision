import FullVisionKit
import SwiftUI

/// What the phone's Camera read while someone is signed in: their card for another class, someone else's card, or one
/// that won't open.
struct ScannedCard: ViewModifier {
  @Environment(Session.self) private var session

  func body(content: Content) -> some View {
    content
      .sheet(isPresented: showing { if case .add = $0 { true } else { false } }) {
        if case .add(let code) = session.scanned { CardView(adding: true, code: code) }
      }
      .alert("Sign Out?", isPresented: showing { if case .other = $0 { true } else { false } }) {
        Button("Sign Out", role: .destructive) { session.signOutForScanned() }
        Button("Cancel", role: .cancel) {}
      } message: {
        if case .other(_, let name) = session.scanned {
          Text("This card is for \(name). " + session.atRisk + "Your card is required to sign in again.")
        }
      }
      .alert("Card Not Opened", isPresented: showing { if case .refused = $0 { true } else { false } }) {
        Button("OK") {}
      } message: {
        if case .refused(let why) = session.scanned { Text(why) }
      }
  }

  private func showing(_ isIt: @escaping (Session.Scanned) -> Bool) -> Binding<Bool> {
    Binding {
      session.scanned.map(isIt) ?? false
    } set: {
      if !$0, let scanned = session.scanned, isIt(scanned) { session.scanned = nil }
    }
  }
}
