import FullVisionKit
import SwiftUI
import TeacherKit

/// One criterion or competency: its name, − and +, its comment, its level buttons, and behind its name the checklist or
/// what each level looks like.
struct LevelRow: View {
  let page: GradePage
  let row: Rules.PhoneRow
  @Environment(Grading.self) private var grading
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var size

  private var detail: Bool { row.advice != nil || !row.words.isEmpty }
  private func key(_ what: String) -> String { "\(what) \(page.aid) \(row.studentId.rawValue) \(row.rowId.rawValue)" }
  private func isOpen(_ what: String) -> Bool { grading.opened.contains(key(what)) }
  private func toggle(_ what: String) {
    withAnimation(still ? nil : .easeOut(duration: 0.2)) {
      if grading.opened.remove(key(what)) == nil { grading.opened.insert(key(what)) }
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if size.isAccessibilitySize {
        name
        tools
      } else {
        HStack(spacing: 8) {
          name; Spacer(minLength: 0); tools
        }
      }
      if let advice = row.advice, advice.level > 0, !isOpen("detail") {
        Text(advice.words).font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(advice.level).text)
      }
      LevelButtons(page: page, row: row).disabled(row.isLocked)
      if !row.chosen.isEmpty { Text(row.chosen).font(.subheadline.weight(.semibold)) }
      if isOpen("detail") {
        if let advice = row.advice {
          Checklist(page: page, row: row, advice: advice)
        } else {
          LooksLike(words: row.words)
        }
      }
      if let comment = row.comment {
        RowComment(page: page, row: row, comment: comment, open: isOpen("comment"))
      }
    }
  }

  @ViewBuilder private var name: some View {
    if detail {
      Button {
        toggle("detail")
      } label: {
        HStack(spacing: 6) {
          title
          Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
            .rotationEffect(.degrees(isOpen("detail") ? 180 : 0))
        }
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(
        row.advice.map { "\(row.name), checklist, \(Int($0.ticked)) ticked" }
          ?? "\(row.name), what each level looks like"
      )
      .accessibilityValue(isOpen("detail") ? "Open" : "Closed")
    } else {
      title.frame(minHeight: 44)
    }
  }
  private var title: some View {
    Text(row.name).font(.headline).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
  }

  private var tools: some View {
    HStack(spacing: 8) {
      FineTune(page: page, row: row).disabled(row.isLocked)
      if let comment = row.comment {
        let has = !comment.text.isEmpty || row.alone.contains { !$0.text.isEmpty }
        Button {
          toggle("comment")
        } label: {
          Image(systemName: has ? "text.bubble.fill" : "text.bubble").foregroundStyle(has ? Color.action : Color.ink)
            .modifier(Square())
        }
        .accessibilityLabel((has ? "Edit the comment on " : "Comment on ") + row.name)
      }
      if !row.back.isEmpty || !row.apart.isEmpty { RowMore(page: page, row: row) }
    }
    .buttonStyle(.plain)
  }
}

/// A 44-point square button's face.
struct Square: ViewModifier {
  var isOn = false
  var look = LevelLook(0)

  func body(content: Content) -> some View {
    content
      .font(.body.weight(.semibold))
      .frame(width: 44, height: 44)
      .background(isOn ? look.text : Color.page, in: .rect(cornerRadius: 10))
      .contentShape(.rect)
  }
}

/// − and + on the level chosen. Emerging has no −, and Extending no +.
struct FineTune: View {
  let page: GradePage
  let row: Rules.PhoneRow
  @Environment(Grading.self) private var grading
  @Environment(\.undoManager) private var undo

  var body: some View {
    ForEach(row.signs, id: \.sign) { sign in
      let look = LevelLook(row.level?.level)
      Button {
        Task {
          let saved = await grading.save(page, row.studentId) {
            try await $0.phoneSignPicked($1, rowId: row.rowId, sign: sign.sign, byCompetency: $2)
          }
          grading.offerUndo(saved?.change, undo, "Fine-Tune")
        }
      } label: {
        Image(systemName: sign.sign > 0 ? "plus" : "minus")
          .foregroundStyle(sign.isOn ? .white : sign.isOff ? Color.quietMark : look.text)
          .modifier(Square(isOn: sign.isOn, look: look))
      }
      .disabled(sign.isOff)
      .accessibilityLabel(sign.spoken)
      .accessibilityAddTraits(sign.isOn ? .isSelected : [])
    }
  }
}

/// The level buttons. A tap chooses, and taps off the one chosen; a competency's level held shows what it looks like.
struct LevelButtons: View {
  let page: GradePage
  let row: Rules.PhoneRow
  @Environment(Grading.self) private var grading
  @Environment(\.undoManager) private var undo
  @State private var showing: Rules.PhoneLevel?
  @State private var wasHeld = false

  var body: some View {
    Columns(spacing: 8) {
      ForEach(row.levels, id: \.key) { level in
        let look = LevelLook(level.level)
        Button {
          if wasHeld { wasHeld = false } else { choose(level) }
        } label: {
          Text(level.code)
            .font(.headline)
            .foregroundStyle(level.isOn && !row.isMixed ? .white : level.isOn ? look.text : Color.ink)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(level.isOn ? (row.isMixed ? look.tint : look.text) : Color.page, in: .rect(cornerRadius: 10))
            .overlay { if level.isOn { RoundedRectangle(cornerRadius: 10).stroke(look.text, lineWidth: 1.5) } }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .simultaneousGesture(
          LongPressGesture(minimumDuration: 0.45).onEnded { _ in
            if row.isCompetency { (wasHeld, showing) = (true, level) }
          }
        )
        .accessibilityLabel(level.spoken)
        .accessibilityAddTraits(level.isOn ? .isSelected : [])
        .accessibilityActions { if row.isCompetency { Button("What This Level Looks Like") { showing = level } } }
      }
    }
    .sensoryFeedback(.selection, trigger: row.level?.key)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Level for \(row.name)")
    .sheet(item: $showing, onDismiss: { wasHeld = false }, content: { LevelSheet(competency: row.rowId, level: $0) })
  }

  private func choose(_ level: Rules.PhoneLevel) {
    Task {
      let saved = await grading.save(page, row.studentId) {
        try await $0.phoneLevelPicked($1, rowId: row.rowId, key: level.key, byCompetency: $2)
      }
      grading.offerUndo(saved?.change, undo, "Level")
    }
  }
}

extension Rules.PhoneLevel: @retroactive Identifiable { public var id: Double { key } }

/// The checks under each level. Ticking suggests a level, and writes it unless the teacher picked one.
private struct Checklist: View {
  let page: GradePage
  let row: Rules.PhoneRow
  let advice: Rules.PhoneAdvice
  @Environment(Grading.self) private var grading

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(advice.words).fontWeight(.semibold)
        if !advice.hint.isEmpty { Text(advice.hint).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      ForEach(row.words, id: \.name) { level in
        VStack(alignment: .leading, spacing: 4) {
          Text(level.name).font(.subheadline.bold()).foregroundStyle(LevelLook(level.level).text)
          ForEach(level.checks, id: \.id) { check in
            PickRow(title: check.words, isOn: check.isTicked, one: false) {
              tick(check)
            }
            .frame(minHeight: 44)
          }
        }
      }
    }
    .padding(12)
    .background(Color.page, in: .rect(cornerRadius: 12))
  }

  private func tick(_ check: Rules.PhoneCheck) {
    guard let cell = grading.cell(page, row.studentId) else { return }
    Task {
      _ = try? await grading.rules.cardBoxTicked(cell, rowId: row.rowId, checkId: check.id, isOn: !check.isTicked)
    }
  }
}

/// What each level looks like on this criterion.
private struct LooksLike: View {
  let words: [Rules.PhoneLevelWords]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(words, id: \.name) { word in
        VStack(alignment: .leading, spacing: 2) {
          Text(word.name).font(.subheadline.bold()).foregroundStyle(LevelLook(word.level).text)
          Text(word.words)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(12)
    .background(Color.page, in: .rect(cornerRadius: 12))
  }
}

/// ⋯ on a row of a split card: a member graded on their own there, or put back.
private struct RowMore: View {
  let page: GradePage
  let row: Rules.PhoneRow
  @Environment(Grading.self) private var grading

  var body: some View {
    Menu {
      if !row.back.isEmpty { Button(row.back, action: askBack) }
      ForEach(row.apart, id: \.studentId) { member in Button(member.label) { apart(member.studentId) } }
    } label: {
      Image(systemName: "ellipsis").foregroundStyle(Color.ink).modifier(Square())
    }
    .accessibilityLabel("More for \(row.name)")
  }

  private func apart(_ student: Door.StudentId) {
    guard let cell = grading.cell(page, student) else { return }
    Task { grading.say((try? await grading.rules.rowSeparated(cell, rowId: row.rowId)) ?? nil) }
  }

  /// Asked first when it changes what the member has there.
  private func askBack() {
    guard let cell = grading.cell(page, row.studentId) else { return }
    let back: @MainActor () async -> Void = { [grading] in
      grading.say((try? await grading.rules.rowRejoined(cell, rowId: row.rowId)) ?? nil)
    }
    Task {
      let title = grading.cards[page.id]?.title ?? ""
      let asks: Rules.GraderQuestion?
      do {
        asks = try await grading.rules.rowBackQuestion(cell, rowId: row.rowId, title: title)
      } catch { return }
      guard let asks else { return await back() }
      grading.question = .init(asks: Asks(title: asks.title, message: asks.message), button: asks.yes, yes: back)
    }
  }
}
