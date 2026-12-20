import FullVisionKit
import SwiftUI

/// One student's card: what came in, then the marks, then the comment, over the Return bar.
struct CardView: View {
  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading

  var body: some View {
    Group {
      if let card = grading.cards[page.id] {
        ScrollView {
          VStack(alignment: .leading, spacing: 16) { content(card) }.padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { ReturnBar(page: page, card: card) }
      } else {
        ProgressView().frame(maxHeight: .infinity)
      }
    }
    .task(id: [teacher.version, grading.byTag.hashValue]) { await grading.read(page) }
  }

  @ViewBuilder private func content(_ card: GradeCard) -> some View {
    if !card.chips.isEmpty { chips(card.chips) }
    if let work = card.work { WorkOnCard(page: page, work: work) }
    if !card.note.isEmpty { Text(card.note).foregroundStyle(Color.ink2) }
    if let points = card.points { PointsView(page: page, points: points, locked: card.locked) }
    if let completion = card.completion { CompletionView(page: page, mark: completion.mark, locked: card.locked) }
    let closed = card.work?.notIn != nil && !grading.opened.contains(page.id)
    ForEach(card.parts, id: \.name) { part in
      if closed {
        NotScored(page: page, rows: part.rows)
      } else {
        PartView(page: page, part: part, locked: card.locked)
      }
    }
    Card {
      TypedField(
        key: "\(page.id)/comment", label: card.comment.label, saved: card.comment.text, titled: true,
        bank: card.comment.bank ? { try? await teacher.read("bank", page.aid, page.sid, nil) } : nil
      ) {
        await teacher.mark("setComment", page.aid, page.sid, $0) != nil
      }
    }
  }

  private func chips(_ chips: [GradeCard.Chip]) -> some View {
    Flow {
      ForEach(chips, id: \.self) { chip in
        if let sid = chip.sid, let status = chip.status {
          Button {
            grading.setStatus(page.aid, sid, status)
          } label: {
            Label(chip.text, systemImage: "xmark").labelStyle(TrailingIcon())
          }
          .accessibilityLabel("Take Off \(chip.text)")
        } else {
          Text(chip.text).padding(.vertical, 12)
        }
      }
      .font(.subheadline.weight(.semibold))
      .foregroundStyle(Color.ink)
      .padding(.horizontal, 12)
      .frame(minHeight: 44)
      .background(.white, in: .rect(cornerRadius: 10))
      .buttonStyle(.plain)
    }
  }
}

/// The words, then the mark that takes them off.
private struct TrailingIcon: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: 6) {
      configuration.title
      configuration.icon.font(.caption.weight(.bold))
    }
    .frame(minHeight: 44)
    .contentShape(.rect)
  }
}

/// A student's rows, or the group's when the piece is split between them.
private struct PartView: View {
  let page: GradePage
  let part: GradeCard.Part
  let locked: Bool

  var body: some View {
    Card {
      if !part.name.isEmpty {
        Pair {
          Text(part.name).font(.title3.bold()).accessibilityAddTraits(.isHeader)
        } trailing: {
          if let overall = part.overall {
            Text(overall.text).fontWeight(.semibold).foregroundStyle(LevelLook(overall.tone).text)
          }
        }
        .padding(.bottom, 12)
      }
      ForEach(Array(part.rows.enumerated()), id: \.element.id) { at, row in
        if at > 0 { Divider().padding(.vertical, 16) }
        LevelRow(page: page, row: row, locked: locked || part.held == true)
      }
    }
  }
}

/// With nothing handed in, the rows wait under Grade From Paper until one is tapped.
private struct NotScored: View {
  let page: GradePage
  let rows: [GradeRow]
  @Environment(Grading.self) private var grading

  var body: some View {
    Card(padding: 0) {
      ForEach(Array(rows.enumerated()), id: \.element.id) { at, row in
        if at > 0 { Divider().padding(.leading, 16) }
        Button {
          grading.opened.insert(page.id)
        } label: {
          HStack {
            Text(row.name).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
            Spacer()
            Text(row.level?.said ?? "Not scored").foregroundStyle(Color.ink2)
            Chevron()
          }
          .padding(16)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
  }
}
