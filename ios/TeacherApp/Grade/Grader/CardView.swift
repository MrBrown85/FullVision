import FullVisionKit
import SwiftUI
import TeacherKit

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
    .task(id: [teacher.version, grading.byCompetency.hashValue]) { await grading.read(page) }
  }

  @ViewBuilder private func content(_ card: Rules.PhoneGradeCard) -> some View {
    if !card.chips.isEmpty { chips(card.chips) }
    if let work = grading.works[page.id] { WorkOnCard(page: page, work: work) }
    if !card.notYet.isEmpty { Text(card.notYet).foregroundStyle(Color.ink2) }
    if let points = card.points { PointsView(page: page, points: points, called: card.called, locked: card.isLocked) }
    if let mark = card.complete { CompletionView(page: page, mark: mark, locked: card.isLocked) }
    let closed = grading.works[page.id]?.nothingIn != nil && !grading.opened.contains(page.id)
    ForEach(card.parts, id: \.name) { part in
      if closed {
        NotScored(page: page, rows: part.rows)
      } else {
        PartView(page: page, part: part)
      }
    }
    Card {
      TypedField(
        key: "\(page.id)/comment", label: card.comment.label, saved: card.comment.text, titled: true,
        bank: card.comment.hasBank ? { await grading.bank(page) } : nil
      ) { text in
        guard let cell = grading.cell(page) else { return false }
        return (try? await grading.rules.cardCommentLeft(cell, text: text)) != nil
      }
    }
  }

  private func chips(_ chips: [Rules.PhoneCardChip]) -> some View {
    Flow {
      ForEach(chips, id: \.self) { chip in
        if let student = chip.studentId, let status = chip.status {
          Button {
            grading.setStatus(page, student, status)
          } label: {
            Label(chip.words, systemImage: "xmark").labelStyle(TrailingIcon())
          }
          .accessibilityLabel("Take Off \(chip.words)")
        } else {
          Text(chip.words).padding(.vertical, 12)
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
  let part: Rules.PhonePart

  var body: some View {
    Card {
      if !part.name.isEmpty {
        Pair {
          Text(part.name).font(.title3.bold()).accessibilityAddTraits(.isHeader)
        } trailing: {
          if !part.grade.isEmpty {
            Text(part.grade).fontWeight(.semibold).foregroundStyle(LevelLook(part.level).text)
          }
        }
        .padding(.bottom, 12)
      }
      ForEach(Array(part.rows.enumerated()), id: \.element.rowId) { at, row in
        if at > 0 { Divider().padding(.vertical, 16) }
        LevelRow(page: page, row: row)
      }
    }
  }
}

/// With nothing handed in, the rows wait under Grade From Paper until one is tapped.
private struct NotScored: View {
  let page: GradePage
  let rows: [Rules.PhoneRow]
  @Environment(Grading.self) private var grading

  var body: some View {
    Card(padding: 0) {
      ForEach(Array(rows.enumerated()), id: \.element.rowId) { at, row in
        if at > 0 { Divider().padding(.leading, 16) }
        Button {
          grading.opened.insert(page.id)
        } label: {
          HStack {
            Text(row.name).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
            Spacer()
            Text(row.level?.spoken ?? "Not scored").foregroundStyle(Color.ink2)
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
