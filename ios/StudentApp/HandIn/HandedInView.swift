import FullVisionKit
import StudentAPI
import SwiftUI

/// What the student handed in, with Replace and Unsend while the teacher has not started on it. For work to revise, the
/// first version.
struct HandedInView: View {
  let piece: Piece
  @Environment(Session.self) private var session
  @Environment(\.dynamicTypeSize) private var size
  @State private var pages: [HandIns.OwnPage]?
  /// The teacher's marks, by page, once the work came back with some.
  @State private var marks: [String: [Mark]] = [:]
  @State private var writing: WritingBody?
  @State private var failed = false
  @State private var tries = 0
  @State private var replacing = false
  @State private var askingToUnsend = false
  @State private var unsending = false
  @State private var refused: String?

  var body: some View {
    let sent = piece.work?.sent
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text(
          back
            ? piece.feedbackLine
            : [first ? "First Version" : "Handed In", piece.sentAt].filter { !$0.isEmpty }.joined(separator: " · ")
        )
        .font(.subheadline).foregroundStyle(Color.ink2)
        if piece.isLate, !first { Text("Late").font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(1).text) }
      }
      if !first, !back { standing }
      if let note = sent?.note, !note.isEmpty, !first {
        Card {
          Text("Note for Your Teacher").font(.headline).padding(.bottom, 4)
          Text(note)
        }
      }
      if let writing { Card { WritingText(writing: writing) } }
      if let pages {
        ForEach(Array(pages.enumerated()), id: \.element.id) { at, page in
          MarkedPage(
            image: page.image, marking: Marking(marks[page.id] ?? [], turn: page.turn), label: "Page \(at + 1)")
        }
      } else if failed {
        VStack(spacing: 12) {
          Text("The pages did not load. Check the internet connection and try again.").multilineTextAlignment(.center)
          Button("Try Again", systemImage: "arrow.clockwise") { tries += 1 }.buttonStyle(.bordered)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 32)
      } else if sent?.on_paper != true {
        ProgressView("Loading Work…").frame(maxWidth: .infinity).padding(.vertical, 32)
      }
    }
    .navigationTitle("Your Work")
    .navigationBarTitleDisplayMode(.inline)
    .task(id: Asked(sent: sent?.submission_id, tries: tries)) { await fetch() }
    .alert("Replace Work?", isPresented: $replacing) {
      Button("Replace") { session.handIns?.open(piece, piece.revision?.state == "sent" ? .revision : .replace) }
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(replaceWords)
    }
    .alert("Withdraw Work?", isPresented: $askingToUnsend) {
      Button("Withdraw", role: .destructive, action: unsend)
      Button("Cancel", role: .cancel) {}
    } message: {
      Text(unsendWords)
    }
    .alert(
      "Work Not Withdrawn",
      isPresented: Binding {
        refused != nil
      } set: {
        if !$0 { refused = nil }
      }
    ) {
    } message: {
      Text(refused ?? "")
    }
  }

  private struct Asked: Equatable { let sent: String?, tries: Int }

  private var first: Bool { piece.stand == .revise }
  /// Back from the teacher: nothing about grading or changing it is said.
  private var back: Bool { piece.stand == .back }
  private var count: Int { piece.work?.sent?.pages ?? 0 }
  private var photos: String { count == 1 ? "Your photo" : "Your \(count) photos" }
  private var replaceWords: String {
    (count > 0
      ? photos + " will be deleted when the new photos are handed in. Deleted photos cannot be restored."
      : "The current work stays in place until the new work is handed in.")
      + (piece.work?.late_now == true ? " The due date has passed, so the new work is marked Late." : "")
  }
  private var unsendWords: String {
    if piece.revision != nil {
      return (count > 0 ? photos + " will be deleted. Deleted photos cannot be restored. " : "")
        + "Your first version and its grade stay."
    }
    return (count > 0 ? photos + " will be deleted and " + piece.title : piece.title)
      + " returns to Assignments."
      + (count > 0 ? " Deleted photos cannot be restored." : "") + " After grading starts, ask your teacher instead."
  }

  @ViewBuilder private var standing: some View {
    if let sent = piece.work?.sent {
      if sent.on_paper {
        Text("Handed in on paper")
      } else if sent.grading {
        Locked(words: "Your teacher is grading this")
      } else if session.handIns?.all[piece.id]?.isUnderWay == true {
        Text("The new work is not handed in yet. Your teacher still has this work.")
        BigButton("Finish Handing In", systemImage: "tray.and.arrow.up", prominent: true) {
          session.handIns?.open(piece, .replace)
        }
      } else if sent.can_change {
        Text("Grading has not started. You can still change this work.")
        let row = size.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
        row {
          BigButton("Replace", systemImage: "arrow.2.squarepath") { replacing = true }
          BigButton("Withdraw", systemImage: "arrow.uturn.backward", busy: unsending) { askingToUnsend = true }
        }
      } else if sent.can_send == true, piece.takesWork {
        Text(
          "Your photos will appear before the \(sent.pages == 1 ? "page" : "\(sent.pages) pages") your teacher added.")
        BigButton("Hand In Work", systemImage: "tray.and.arrow.up", prominent: true) {
          session.handIns?.open(piece, .new)
        }
      }
    }
  }

  private func fetch() async {
    guard let handIns = session.handIns, piece.work?.sent != nil || first else { return }
    failed = false
    let version = first ? piece.revision?.first_version ?? 1 : nil
    async let pages = handIns.pages(piece.id, version: version, group: piece.group != nil)
    async let writing = piece.work?.sent?.writing == nil ? nil : handIns.writing(piece.id, version: version)
    async let given = piece.marks == nil ? [:] : handIns.marks(piece.id)
    let (got, words, marked) = await (pages, writing, given)
    guard !Task.isCancelled else { return }
    (self.pages, self.writing, marks, failed) = (got, words, marked, got == nil)
  }

  private func unsend() {
    unsending = true
    Task {
      refused = await session.handIns?.unsend(piece)
      unsending = false
      guard refused == nil, session.page != nil else { return }
      session.showOnAssignments(piece.id)
    }
  }
}

/// What the student cannot change, and why.
struct Locked: View {
  let words: String

  var body: some View {
    Label(words, systemImage: "lock.fill")
      .foregroundStyle(Color.ink2)
      .padding(.vertical, 12)
      .padding(.horizontal, 14)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color.page, in: .rect(cornerRadius: 12))
  }
}
