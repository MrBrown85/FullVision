import FullVisionKit
import SwiftUI

/// Where a hand-in stands once Hand In is pressed.
struct HandInOutcome: View {
  enum Look: Equatable { case sending, waiting, pageFailed(Int), expired, done(Date) }

  let handIn: HandIn
  let look: Look
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    ScrollView {
      VStack(spacing: 20) {
        Image(systemName: icon)
          .font(.system(size: 64))
          .foregroundStyle(colour)
          .symbolEffect(.bounce, value: look == .sending)
          .accessibilityHidden(true)
        Text(title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        if !words.isEmpty { Text(words) }
        if look == .sending, !handIn.pages.isEmpty {
          ProgressView(value: Double(handIn.upCount), total: Double(handIn.pages.count)).frame(maxWidth: 280)
        } else if look == .sending {
          ProgressView()
        }
        ScrollView(.horizontal) {
          HStack(spacing: 10) {
            ForEach(Array(handIn.pages.enumerated()), id: \.element.id) { at, page in
              PageThumb(page: page)
                .frame(height: 110)
                .overlay(alignment: .bottomTrailing) { mark(at, page) }
                .accessibilityLabel(
                  "Page \(at + 1)" + (page.isUp || isDone ? ", sent" : look == .pageFailed(at) ? ", not sent" : ""))
            }
          }
          .padding(6)
        }
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .defaultScrollAnchor(.center, for: .alignment)
        buttons
      }
      .multilineTextAlignment(.center)
      .padding(24)
      .frame(maxWidth: 520)
      .frame(maxWidth: .infinity)
    }
    .background(Color.page)
    .onAppear(perform: say)
    .onChange(of: look, say)
  }

  private func say() { if look != .sending { AccessibilityNotification.Announcement(title).post() } }
  private var isDone: Bool { if case .done = look { true } else { false } }
  private var one: Bool { handIn.pages.count == 1 }

  private var title: String {
    switch look {
    case .sending: "Handing In…"
    case .waiting: "Not Handed In Yet"
    case .pageFailed(let at): "Page \(at + 1) Not Handed In"
    case .expired: "Not Handed In"
    case .done: "Handed In"
    }
  }
  private var words: String {
    let device = UIDevice.current.userInterfaceIdiom == .pad ? "iPad" : "iPhone"
    switch look {
    case .sending: return handIn.pages.isEmpty ? "" : "\(handIn.upCount) of \(handIn.pages.count) sent"
    case .waiting where handIn.pages.isEmpty:
      return "Your writing is saved. It will be handed in when the device is online."
    case .waiting:
      return (one ? "Your photo is" : "Your \(handIn.pages.count) photos are")
        + " saved on this \(device). \(one ? "It" : "They") will be handed in when the device is online."
    case .pageFailed:
      let by =
        handIn.finishBy.map {
          " Finish by " + Day.withTime($0) + ", or \(one ? "the page" : "every page") must be handed in again."
        } ?? ""
      return "Your pages are still on this \(device)." + by + " Your teacher sees the work after every page is sent."
    case .expired:
      return
        "The upload took too long and was stopped. Your \(handIn.pages.isEmpty ? "writing is" : one ? "photo is" : "photos are") still here. Hand it in again."
    case .done(let at): return Day.withTime(at)
    }
  }
  private var icon: String {
    switch look {
    case .sending: "tray.and.arrow.up"
    case .waiting: "wifi.slash"
    case .pageFailed: "exclamationmark.circle.fill"
    case .expired: "clock.badge.exclamationmark"
    case .done: "checkmark.circle.fill"
    }
  }
  private var colour: Color {
    switch look {
    case .sending: .action
    case .waiting, .expired: LevelLook(2).line
    case .pageFailed: .missing
    case .done: .handedIn
    }
  }

  @ViewBuilder private func mark(_ at: Int, _ page: WorkPage) -> some View {
    if page.isUp || isDone {
      Image(systemName: "checkmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(
        .white, LevelLook(3).line
      ).offset(x: 6, y: 6)
    } else if look == .pageFailed(at) {
      Image(systemName: "exclamationmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(
        .white, Color.missing
      ).offset(x: 6, y: 6)
    }
  }

  private func back() {
    dismiss()
    session.showOnAssignments(handIn.piece)
  }

  @ViewBuilder private var buttons: some View {
    VStack(spacing: 10) {
      switch look {
      case .sending: EmptyView()
      case .waiting:
        BigButton("Try Again", systemImage: "arrow.clockwise", prominent: true) { Task { await handIn.go() } }
        BigButton("Back to Assignments", systemImage: "list.bullet", action: back)
      case .pageFailed(let at):
        BigButton("Hand In Page \(at + 1) Again", systemImage: "arrow.clockwise", prominent: true) {
          Task { await handIn.go() }
        }
        if handIn.pages.indices.contains(at) {
          BigButton("Remove Page \(at + 1)", systemImage: "trash") { handIn.remove(handIn.pages[at]) }
        }
        Text("If this happens again, show your teacher this screen.").font(.footnote).foregroundStyle(Color.ink2)
      case .expired:
        BigButton("Hand In Again", systemImage: "tray.and.arrow.up", prominent: true) { Task { await handIn.go() } }
      case .done: BigButton("Back to Assignments", systemImage: "list.bullet", prominent: true, action: back)
      }
    }
    .padding(.top, 8)
  }
}
