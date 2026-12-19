import FullVisionKit
import StudentAPI
import SwiftUI

/// One criterion, its levels highest first as the printed rubric has them. The student's own level is boxed with the
/// teacher's words under it, the next one up is open, and the rest fold to their names.
struct CriterionCard: View {
  let row: ResultRow
  var whose: Whose?

  var body: some View {
    let levels = Array((row.whole ?? []).reversed())
    let mine = levels.firstIndex { $0.you == true }
    Card(padding: 12) {
      Pair {
        Text(row.name).accessibilityAddTraits(.isHeader)
      } trailing: {
        Text(row.text.isEmpty ? "Not Graded" : row.text).foregroundStyle(LevelLook(row.level).text)
      }
      .font(.headline)
      .padding(.horizontal, 8)
      .padding(.bottom, whose == nil ? 8 : 2)
      if whose != nil { WhoseLine(whose: whose).padding([.horizontal, .bottom], 8) }
      if let was = row.was {
        Text("Was " + was).font(.subheadline).foregroundStyle(Color.ink2).padding([.horizontal, .bottom], 8)
      }
      if mine == nil { TeacherWords(row: row) }
      ForEach(Array(levels.enumerated()), id: \.offset) { at, level in
        if at == mine {
          OwnLevel(
            level: level, name: levels.count == 4 ? level.name : row.levelName ?? level.name,
            sign: levels.count == 4 ? sign : nil)
          TeacherWords(row: row)
        } else {
          OtherLevel(level: level, open: at + 1 == mine || (level.checks.contains { $0.ticked }))
        }
      }
    }
  }

  private var sign: String? { row.text.hasSuffix("+") ? "plus" : row.text.hasSuffix("−") ? "minus" : nil }
}

private struct TeacherWords: View {
  let row: ResultRow

  var body: some View {
    let words = [row.comment, row.own ?? ""].filter { !$0.isEmpty }
    if !words.isEmpty {
      VStack(spacing: 8) { ForEach(words, id: \.self) { Said(text: $0) } }.padding(.vertical, 8)
    }
  }
}

private struct OwnLevel: View {
  let level: ResultStep
  let name: String
  let sign: String?

  var body: some View {
    let look = LevelLook(level.level)
    VStack(alignment: .leading, spacing: 4) {
      HStack(spacing: 8) {
        Text(name).font(.headline).foregroundStyle(look.text)
        if let sign {
          Image(systemName: sign + ".circle.fill").font(.title3).foregroundStyle(.white, look.text).accessibilityLabel(
            sign)
        }
      }
      LevelWords(level: level)
    }
    .padding(12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(look.tint, in: .rect(cornerRadius: 12))
    .overlay { RoundedRectangle(cornerRadius: 12).stroke(look.line, lineWidth: 2) }
    .accessibilityElement(children: .combine)
    .accessibilityValue("Your level")
  }
}

private struct OtherLevel: View {
  let level: ResultStep
  @State var open: Bool

  var body: some View {
    let bare = level.descriptor.isEmpty && level.checks.isEmpty
    Button {
      withAnimation(.easeOut(duration: 0.2)) { open.toggle() }
    } label: {
      VStack(alignment: .leading, spacing: 4) {
        HStack {
          Text(level.name).font(.subheadline.bold()).foregroundStyle(LevelLook(level.level).text)
          Spacer()
          if !bare {
            Image(systemName: "chevron.down")
              .font(.footnote.weight(.semibold))
              .foregroundStyle(Color.quietMark)
              .rotationEffect(.degrees(open ? 180 : 0))
              .accessibilityHidden(true)
          }
        }
        if open { LevelWords(level: level) }
      }
      .padding(12)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(bare)
    .accessibilityValue(bare ? "" : open ? "Open" : "Closed")
  }
}

private struct LevelWords: View {
  let level: ResultStep

  var body: some View {
    if !level.descriptor.isEmpty { Text(level.descriptor).multilineTextAlignment(.leading) }
    ForEach(level.checks, id: \.id) { check in
      Label(check.label, systemImage: check.ticked ? "checkmark.circle.fill" : "circle")
        .accessibilityValue(check.ticked ? "Ticked" : "Not ticked")
    }
  }
}

/// A Single-Point Rubric's criterion: the level, and the teacher's two notes.
struct SinglePointCard: View {
  let row: ResultRow
  var whose: Whose?

  var body: some View {
    Card {
      Pair {
        Text(row.name)
      } trailing: {
        Text(row.text).foregroundStyle(LevelLook(row.level).text)
      }.font(.headline)
      WhoseLine(whose: whose)
      note("Went Beyond", row.beyond, LevelLook(4))
      note("Work On", row.comment, LevelLook(2))
      if let own = row.own, !own.isEmpty { Said(text: own).padding(.top, 8) }
    }
  }

  @ViewBuilder private func note(_ title: String, _ words: String?, _ look: LevelLook) -> some View {
    if let words, !words.isEmpty {
      VStack(alignment: .leading, spacing: 4) {
        Text(title).font(.subheadline.bold()).foregroundStyle(look.text)
        Text(words)
      }
      .padding(12)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(look.tint, in: .rect(cornerRadius: 12))
      .padding(.top, 8)
    }
  }
}

/// The Whole Rubric, from See the Rubric on work not back yet: every criterion with what each level asks, highest
/// first. A Single-Point Rubric has only its goal (s/rubric-whole.ts).
struct WholeRubricView: View {
  let piece: Piece

  var body: some View {
    Screen {
      VStack(alignment: .leading, spacing: 2) {
        Text(piece.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text("How it will be graded.").font(.subheadline).foregroundStyle(Color.ink2)
      }
      if let rubric = piece.result.rubric {
        ForEach(rubric.rows, id: \.id) { row in
          let single = rubric.style == "single_point"
          let levels = (row.whole ?? []).reversed().filter {
            single ? $0.level == 3 : !$0.descriptor.isEmpty || !$0.checks.isEmpty
          }
          Card(padding: 12) {
            Text(row.name).font(.headline).accessibilityAddTraits(.isHeader).padding([.horizontal, .bottom], 8)
            ForEach(levels, id: \.level) { level in
              VStack(alignment: .leading, spacing: 4) {
                Text(single ? "The Goal" : level.name).font(.subheadline.bold())
                  .foregroundStyle(LevelLook(level.level).text)
                LevelWords(level: level)
              }
              .padding(12)
              .frame(maxWidth: .infinity, alignment: .leading)
              .accessibilityElement(children: .combine)
            }
          }
        }
      }
    }
    .navigationTitle("The Whole Rubric")
    .navigationBarTitleDisplayMode(.inline)
  }
}
