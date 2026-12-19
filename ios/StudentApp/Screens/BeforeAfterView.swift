import FullVisionKit
import StudentAPI
import SwiftUI

/// Before and After (s/page-view.ts, compareHtml): a revision that came back, beside its first version. Each row's level
/// then and now, or No change; Your Result then and now; what the teacher asked and what the student did. The levels are
/// the server's: nothing here works a grade out.
struct BeforeAfterView: View {
  let piece: Piece
  let before: Before
  @Environment(Session.self) private var session
  @State private var first: [HandIns.OwnPage]?
  @State private var now: [HandIns.OwnPage]?

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        if !piece.feedbackLine.isEmpty {
          Text("Revision · " + piece.feedbackLine).font(.subheadline).foregroundStyle(Color.ink2)
        }
      }
      Card {
        HStack(alignment: .top, spacing: 12) {
          Version(label: "First Version", page: first?.first, sent: piece.revision?.first_sent_at)
          Version(label: "Your Revision", page: now?.first, sent: piece.revision?.revision_sent_at)
        }
        Divider().padding(.vertical, 8)
        ForEach(Array(before.rows.enumerated()), id: \.offset) { _, row in
          Line(
            name: row.name, then: row.before, thenLevel: row.beforeLevel, now: row.after, level: row.level,
            same: row.same)
        }
        if !before.result.text.isEmpty, !piece.result.result.text.isEmpty {
          Divider().padding(.vertical, 4)
          Line(
            name: "Your Result", then: before.result.text, thenLevel: nil,
            now: piece.result.result.text, level: piece.result.result.level, same: false)
        }
      }
      if let asked = piece.revision?.what_to_fix?.trimmed, !asked.isEmpty {
        Card {
          CardTitle("Your Teacher Asked")
          Text(asked)
        }
      }
      if let did = piece.revision?.revision_note?.trimmed, !did.isEmpty {
        Card {
          CardTitle("You Did")
          Text(did)
        }
      }
    }
    .navigationTitle("Before and After")
    .navigationBarTitleDisplayMode(.inline)
    .task {
      guard let handIns = session.handIns else { return }
      async let then = handIns.pages(piece.id, version: piece.revision?.first_version ?? 1)
      async let again = handIns.pages(piece.id, version: piece.revision?.revision_version ?? 2)
      (first, now) = await (then, again)
    }
  }
}

/// One version's first page and when it was sent.
private struct Version: View {
  let label: String
  let page: HandIns.OwnPage?
  let sent: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Group {
        if let page {
          Image(uiImage: page.image).resizable().scaledToFill()
        } else {
          Color.said.overlay { Image(systemName: "doc.text").font(.title).foregroundStyle(Color.ink2) }
        }
      }
      .frame(maxWidth: .infinity)
      .frame(height: 160)
      .clipShape(.rect(cornerRadius: 10))
      .accessibilityLabel(label + ", page 1")
      Text(label).font(.subheadline.weight(.semibold))
      if let day = Day(sent.map { String($0.prefix(10)) }) {
        Text("Sent " + day.short).font(.footnote).foregroundStyle(Color.ink2)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A level then and now, or No change.
private struct Line: View {
  let name: String
  let then: String
  let thenLevel: Int?
  let now: String
  let level: Int?
  let same: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(name).fontWeight(.semibold)
      HStack(spacing: 6) {
        if same {
          Text("No change").foregroundStyle(Color.ink2)
        } else if !then.isEmpty {
          Text(then).foregroundStyle(thenLevel.map { LevelLook($0).text.opacity(0.7) } ?? Color.ink2)
          Image(systemName: "arrow.right").font(.footnote).foregroundStyle(Color.ink2).accessibilityLabel("to")
        }
        Text(now).fontWeight(.bold).foregroundStyle(LevelLook(level ?? 0).text)
      }
      .font(.subheadline)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.vertical, 6)
    .accessibilityElement(children: .combine)
  }
}
