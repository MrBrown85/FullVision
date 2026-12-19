import FullVisionKit
import SwiftUI

/// Scan or type a card, then Is This You? The whole screen when nobody is signed in, and a sheet for Add Another Card.
struct CardView: View {
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var entry: CardEntry
  @State private var scanning = false
  @FocusState private var typing: Bool

  init(adding: Bool = false) { _entry = State(initialValue: CardEntry(adding: adding)) }

  var body: some View {
    NavigationStack(path: $entry.steps) {
      Screen {
        VStack(spacing: 12) {
          Image(systemName: "qrcode.viewfinder")
            .font(.system(size: 88, weight: .light))
            .foregroundStyle(Color.action)
            .accessibilityHidden(true)
          Text(entry.adding ? "Scan the card for your other class" : "Scan the code on your card")
            .font(.title.bold())
            .multilineTextAlignment(.center)
            .accessibilityAddTraits(.isHeader)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 24)
        BigButton("Scan My Card", systemImage: "camera", prominent: true) { Task { await scan() } }
        Card {
          Text("Or type the code").font(.headline).padding(.bottom, 8)
          TextField("Card Code", text: $entry.typed, prompt: Text(verbatim: "ABCD-2345"))
            .accessibilityLabel("Card Code")
            .font(.title2.monospaced())
            .textInputAutocapitalization(.characters)
            .autocorrectionDisabled()
            .submitLabel(.continue)
            .focused($typing)
            .onSubmit(open)
            .modifier(Field())
          if let message = entry.message ?? (entry.card == nil ? session.message : nil) { Message(text: message) }
          BigButton("Continue", systemImage: "arrow.right", busy: entry.busy, action: open).padding(.top, 12)
        }
        if !entry.adding, session.demo == nil {
          Button("Try Demo Mode", systemImage: "play.rectangle") {
            session.startDemo()
            entry.typed = DemoServer.code
            open()
          }
          .frame(maxWidth: .infinity)
          .padding(.top, 8)
        } else if session.demo != nil {
          Text(
            entry.adding
              ? "This is Demo Mode. Any code adds a second sample class."
              : "This is Demo Mode. Any code opens the sample card."
          )
          .multilineTextAlignment(.center)
          .frame(maxWidth: .infinity)
          if !entry.adding {
            Button("Leave Demo Mode", systemImage: "xmark") { session.leaveDemo() }.frame(maxWidth: .infinity)
          }
        }
      }
      .scrollDismissesKeyboard(.interactively)
      .navigationTitle(entry.adding ? "Add Another Card" : "FullVision")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        if entry.adding {
          ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        }
      }
      .navigationDestination(for: CardEntry.Step.self) { step in
        switch step {
        case .check: CheckView(entry: entry)
        case .giveBack: GiveBackView(entry: entry)
        }
      }
    }
    .interactiveDismissDisabled(entry.busy)
    .fullScreenCover(isPresented: $scanning) {
      ScannerView { code in
        scanning = false
        entry.typed = code
        open()
      } failed: {
        scanning = false
        entry.cameraFailed()
      }
    }
  }

  private func open() {
    typing = false
    Task { await entry.open(session) }
  }
  private func scan() async {
    typing = false
    if await ScannerView.ready() { scanning = true } else { entry.cameraFailed() }
  }
}

/// The card was for someone else.
private struct GiveBackView: View {
  let entry: CardEntry

  var body: some View {
    Screen {
      Card {
        Text("Give This Card Back").font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text("This card is for someone else. Give it back to your teacher and ask for your own.").padding(.top, 8)
      }
      .padding(.top, 8)
      BigButton("Use a Different Card", systemImage: "qrcode") { entry.startOver() }
    }
    .navigationBarTitleDisplayMode(.inline)
    .navigationBarBackButtonHidden()
  }
}
