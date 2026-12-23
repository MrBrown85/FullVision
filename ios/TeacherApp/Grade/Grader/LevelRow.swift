import FullVisionKit
import SwiftUI

/// One criterion or competency: its name, − and +, its comment, its level buttons, and behind its name the checklist or
/// what each level looks like.
struct LevelRow: View {
  let page: GradePage
  let row: GradeRow
  let locked: Bool
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @Environment(\.accessibilityReduceMotion) private var still
  @Environment(\.dynamicTypeSize) private var size

  private var detail: Bool { row.checks != nil || !row.words.isEmpty }
  private func key(_ what: String) -> String { "\(what) \(page.aid) \(row.sid) \(row.id)" }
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
      if let checks = row.checks, !checks.suggested.isEmpty, !isOpen("detail") {
        Text(checks.suggested).font(.subheadline.weight(.semibold)).foregroundStyle(LevelLook(checks.tone).text)
      }
      LevelButtons(page: page, row: row).disabled(locked)
      if !row.now.isEmpty { Text(row.now).font(.subheadline.weight(.semibold)) }
      if isOpen("detail") {
        if let checks = row.checks {
          Checklist(page: page, row: row, checks: checks)
        } else {
          LooksLike(words: row.words)
        }
      }
      if row.criterion { RowComment(page: page, row: row, open: isOpen("comment")) }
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
        row.checks.map { "\(row.name), checklist, \($0.ticked) ticked" } ?? "\(row.name), what each level looks like"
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
      FineTune(page: page, row: row).disabled(locked)
      if row.criterion {
        let has = !row.comment.isEmpty || row.own.contains { !$0.text.isEmpty }
        Button {
          toggle("comment")
        } label: {
          Image(systemName: has ? "text.bubble.fill" : "text.bubble").foregroundStyle(has ? Color.action : Color.ink)
            .modifier(Square())
        }
        .accessibilityLabel((has ? "Edit the comment on " : "Comment on ") + row.name)
      }
      if let more = row.more { RowMore(page: page, row: row, more: more) }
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
  let row: GradeRow
  @Environment(Teacher.self) private var teacher
  @Environment(\.undoManager) private var undo

  var body: some View {
    ForEach(row.mods, id: \.value) { mod in
      let look = LevelLook(row.level?.tone ?? 0)
      Button {
        Task {
          await teacher.canUndo(await teacher.mark("setMod", page.aid, row.sid, row.id, mod.value), undo, "Fine-Tune")
        }
      } label: {
        Image(systemName: mod.value > 0 ? "plus" : "minus")
          .foregroundStyle(mod.on ? .white : mod.can ? look.text : Color.quietMark)
          .modifier(Square(isOn: mod.on, look: look))
      }
      .disabled(!mod.can)
      .accessibilityLabel(mod.said)
      .accessibilityAddTraits(mod.on ? .isSelected : [])
    }
  }
}

/// The level buttons. A tap chooses, and taps off the one chosen; a competency's level held shows what it looks like.
struct LevelButtons: View {
  let page: GradePage
  let row: GradeRow
  var chosen: () -> Void = {}
  @Environment(Teacher.self) private var teacher
  @Environment(\.undoManager) private var undo
  @State private var showing: GradeRow.Level?
  @State private var wasHeld = false

  var body: some View {
    Columns(spacing: 8) {
      ForEach(row.buttons, id: \.value) { level in
        let look = LevelLook(level.tone)
        Button {
          if wasHeld { wasHeld = false } else { choose(level) }
        } label: {
          Text(level.code)
            .font(.headline)
            .foregroundStyle(level.on && !row.mixed ? .white : level.on ? look.text : Color.ink)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(level.on ? (row.mixed ? look.tint : look.text) : Color.page, in: .rect(cornerRadius: 10))
            .overlay { if level.on { RoundedRectangle(cornerRadius: 10).stroke(look.text, lineWidth: 1.5) } }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .simultaneousGesture(
          LongPressGesture(minimumDuration: 0.45).onEnded { _ in
            if !row.criterion { (wasHeld, showing) = (true, level) }
          }
        )
        .accessibilityLabel(level.said)
        .accessibilityAddTraits(level.on ? .isSelected : [])
        .accessibilityActions { if !row.criterion { Button("What This Level Looks Like") { showing = level } } }
      }
    }
    .sensoryFeedback(.selection, trigger: row.level?.value)
    .accessibilityElement(children: .contain)
    .accessibilityLabel("Level for \(row.name)")
    .sheet(item: $showing, onDismiss: { wasHeld = false }, content: { LevelSheet(tag: row.id, level: $0.value) })
  }

  private func choose(_ level: GradeRow.Level) {
    Task {
      let answer = await teacher.mark("setLevel", page.aid, row.sid, row.id, level.value)
      await teacher.canUndo(answer, undo, "Level")
      if !level.on { chosen() }
    }
  }
}

extension GradeRow.Level: Identifiable { var id: Int { value } }

/// The checks under each level. Ticking suggests a level, and writes it unless the teacher picked one.
private struct Checklist: View {
  let page: GradePage
  let row: GradeRow
  let checks: GradeRow.Checks
  @Environment(Teacher.self) private var teacher

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(checks.suggested.isEmpty ? "No Level Suggested Yet" : checks.suggested).fontWeight(.semibold)
        if !checks.hint.isEmpty { Text(checks.hint).font(.subheadline).foregroundStyle(Color.ink2) }
      }
      ForEach(checks.levels, id: \.name) { level in
        VStack(alignment: .leading, spacing: 4) {
          Text(level.name).font(.subheadline.bold()).foregroundStyle(LevelLook(level.tone).text)
          ForEach(level.checks, id: \.id) { check in
            PickRow(title: check.label, isOn: check.on, one: false) {
              Task { await teacher.mark("setTick", page.aid, row.sid, row.id, check.id, !check.on) }
            }
            .frame(minHeight: 44)
          }
        }
      }
    }
    .padding(12)
    .background(Color.page, in: .rect(cornerRadius: 12))
  }
}

/// What each level looks like on this criterion.
private struct LooksLike: View {
  let words: [GradeRow.Word]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(words, id: \.name) { word in
        VStack(alignment: .leading, spacing: 2) {
          Text(word.name).font(.subheadline.bold()).foregroundStyle(LevelLook(word.tone).text)
          Text(word.text)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(12)
    .background(Color.page, in: .rect(cornerRadius: 12))
  }
}

/// ⋯ on a row of a split card: a member graded on their own there, or put back (teacher-mobile/grade-group-moves.ts).
private struct RowMore: View {
  private struct Member: Decodable, Sendable { let sid: String, name: String }
  let page: GradePage
  let row: GradeRow
  let more: GradeRow.More
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @State private var members: [Member] = []

  var body: some View {
    Menu {
      if more == .member {
        Button("Back to Group Grade on \(row.name)", action: askBack)
      }
      ForEach(members, id: \.sid) { member in
        Button("Grade \(member.name) Separately on \(row.name)") { apart(member.sid) }
      }
    } label: {
      Image(systemName: "ellipsis").foregroundStyle(Color.ink).modifier(Square())
    }
    .accessibilityLabel("More for \(row.name)")
    .task(id: teacher.version) {
      if more == .group, let now: [Member] = try? await teacher.read("rowMoves", page.aid, page.sid, row.id) {
        members = now
      }
    }
  }

  private func apart(_ sid: String) {
    Task { grading.say(await teacher.mark("apartOnRow", page.aid, sid, row.id)) }
  }

  private func askBack() {
    Task {
      let asks: Asks? = await teacher.grade("backOnRowAsk", page.aid, row.sid, row.id)
      guard let asks else { return await back() }
      grading.question = .init(asks: asks, button: "Back to Group Grade", yes: back)
    }
  }

  private func back() async {
    struct Done: Decodable, Sendable { let said: String, undo: Bool }
    let done: Done? = await teacher.grade("backOnRow", page.aid, row.sid, row.id)
    teacher.changed()
    guard let done else { return }
    let undo: @MainActor () async -> Void = { [grading] in
      grading.say(await grading.teacher.mark("undoBackOnRow"))
    }
    grading.say(done.said, undo: done.undo ? undo : nil)
  }
}
