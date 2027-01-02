import SwiftUI

/// The way to the Privacy Policy, in both apps' Settings: Apple asks for it there.
public struct PrivacyPolicy: View {
  public init() {}

  public var body: some View {
    Section {
      Link(destination: URL(string: "https://fullvision.ca/privacy.html")!) {
        Label("Privacy Policy", systemImage: "hand.raised")
      }
    }
  }
}
