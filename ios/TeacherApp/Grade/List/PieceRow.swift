import FullVisionKit
import SwiftUI

/// One assessment on the list: its name, its category and what waits on it. A tap grades it; a quiz says where it is
/// graded. A swipe has Add Work and More; pressed and held, it opens all it can do.
struct PieceRow: View {
  let row: GradeList.Row
  /// On To Grade, where the number alone says it.
  let toGrade: Bool
  let open: (Opened) -> Void
  let show: (PieceSheet) -> Void
  @Environment(Teacher.self) private var teacher
  @State private var menu: PieceMenu?
  @State private var quiz = false
  @State private var more = false
  /// What was picked on the More sheet, done once it has closed: one sheet can't open over another leaving.
  @State private var next: (() -> Void)?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Button {
        if row.quiz { quiz = true } else { open(Opened(assessment: row.id, waiting: row.waiting > 0)) }
      } label: {
        HStack(spacing: 12) {
          words.frame(maxWidth: .infinity, alignment: .leading)
          if toGrade { number }
        }
        .contentShape(.rect)
      }
      .buttonStyle(RowPress())
      if row.asking > 0 {
        Button("\(row.asking) \(row.asking == 1 ? "Group" : "Groups") Asking", systemImage: "person.2") {
          show(.asking(row))
        }
        .font(.subheadline.weight(.semibold))
        .foregroundStyle(Color.revise)
        .frame(minHeight: 32)
        .buttonStyle(.borderless)
        .transition(.scale(scale: 0.9, anchor: .leading).combined(with: .opacity))
      }
    }
    .contextMenu {
      if let menu {
        Section(menu.line) {
          ForEach(choices(menu)) { choice in
            Button(action: choice.run) {
              Text(choice.title)
              Text(choice.line)
              Image(systemName: choice.icon)
            }
          }
        }
      }
    }
    .swipeActions(edge: .trailing, allowsFullSwipe: false) {
      Button("More", systemImage: "ellipsis") { more = true }.tint(Color.ink2)
      if menu?.scan == true {
        Button("Add Work", systemImage: "camera") { show(.addWork(row.id, nil)) }.tint(Color.action)
      }
    }
    .sheet(isPresented: $more, onDismiss: runNext) { moreSheet }
    .listRowSeparatorTint(Color.hairline)
    .alignmentGuide(.listRowSeparatorLeading) { $0[.leading] }
    .task(id: row) { menu = await teacher.grade("menu", row.id) }
    .confirmationDialog(row.title, isPresented: $quiz, titleVisibility: .visible) {
      Button("Grade Everyone") { open(Opened(assessment: row.id)) }
    } message: {
      Text("\(row.waiting) to grade. A quiz is graded in its card on Assignments, on a computer.")
    }
  }

  /// The title, then its category's tag with the row's one count at the far edge, so the counts line up down the list.
  /// Where the two don't fit side by side, as in the largest text, the count goes under the tag.
  private var words: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(row.title).font(.headline).foregroundStyle(Color.ink)
      if row.tag != nil || (!toGrade && !said.isEmpty) {
        ViewThatFits(in: .horizontal) {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            tag.lineLimit(1).fixedSize()
            Spacer(minLength: 0)
            if !toGrade { count.lineLimit(1).fixedSize() }
          }
          VStack(alignment: .leading, spacing: 5) {
            tag
            if !toGrade { count }
          }
        }
      }
    }
  }

  @ViewBuilder private var tag: some View {
    if let tag = row.tag {
      Text(tag.name)
        .font(.caption.weight(.semibold))
        .foregroundStyle(tag.text.map { Color(hex: $0) } ?? Color.ink2)
        .padding(.horizontal, 7).padding(.vertical, 3)
        .background(tag.fill.map { Color(hex: $0) } ?? Color.page, in: .rect(cornerRadius: 5))
    }
  }

  /// How many wait, in a box of its own, so a pile of 18 is told from one of 1 without reading.
  private var number: some View {
    Text("\(row.waiting)")
      .font(.body.weight(.bold)).monospacedDigit()
      .foregroundStyle(Color.actionOnTint)
      .contentTransition(.numericText())
      .padding(.horizontal, 8).padding(.vertical, 5)
      .frame(minWidth: 40)
      .background(Color.said, in: .rect(cornerRadius: 9))
      .accessibilityLabel(said)
  }

  private var count: some View {
    Text(said)
      .font(.footnote.weight(row.waiting > 0 ? .semibold : .regular))
      .foregroundStyle(row.waiting > 0 ? Color.action : Color.ink2)
      .contentTransition(.numericText())
  }

  /// One thing only: what waits to grade, else who is not in (always in ⋯ too), else how the grading stands.
  private var said: String {
    if row.waiting > 0 { return "\(row.waiting) to Grade" }
    if row.notIn > 0 { return "\(row.notIn) Not In" }
    return row.graded.isEmpty ? row.competencies : row.graded
  }

  private func runNext() {
    next?()
    next = nil
  }

  private var moreSheet: some View {
    NavigationStack {
      List(menu.map(choices) ?? []) { choice in
        Button {
          next = choice.run
          more = false
        } label: {
          Label {
            VStack(alignment: .leading, spacing: 2) {
              Text(choice.title).foregroundStyle(Color.ink)
              Text(choice.line).font(.footnote).foregroundStyle(Color.ink2).lineLimit(2)
            }
          } icon: {
            Image(systemName: choice.icon).foregroundStyle(Color.action)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .contentShape(.rect)
        }
      }
      .navigationTitle(row.title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { more = false } } }
    }
    .halfSheet()
  }

  private struct Choice: Identifiable {
    let title: String, line: String, icon: String
    let run: () -> Void
    var id: String { icon }
  }

  private func choices(_ menu: PieceMenu) -> [Choice] {
    var all: [Choice] = []
    if menu.waiting > 0 {
      all.append(
        Choice(title: "Grade the \(menu.waiting) Waiting", line: "Starts with \(menu.firstWaiting)", icon: "tray.full")
        {
          open(Opened(assessment: row.id, waiting: true))
        })
    }
    if menu.notIn > 0 {
      all.append(
        Choice(title: "Add Work for the \(menu.notIn) Not In", line: menu.notInNames, icon: "camera") {
          show(.addWork(row.id, nil))
        })
    }
    if menu.scan {
      all.append(
        Choice(title: "Split a Scan", line: "One PDF of everyone’s pages", icon: "doc.viewfinder") {
          show(.addWork(row.id, nil))
        })
    }
    if menu.wall {
      all.append(
        Choice(title: "Work Wall", line: "Everyone’s work side by side", icon: "square.grid.2x2") {
          open(Opened(assessment: row.id, wall: true))
        })
    }
    all.append(
      Choice(title: "Grade Everyone", line: "All \(menu.everyone), in roster order", icon: "pencil") {
        open(Opened(assessment: row.id))
      })
    return all
  }
}

/// A list row's tap: the row greys under the finger, as Apple's lists do, and lifts back when let go.
struct RowPress: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .background {
        RoundedRectangle(cornerRadius: 12)
          .fill(Color.ink.opacity(configuration.isPressed ? 0.07 : 0))
          .padding(.horizontal, -10).padding(.vertical, -6)
      }
      .animation(.easeOut(duration: configuration.isPressed ? 0.05 : 0.25), value: configuration.isPressed)
  }
}

/// A piece with drafts waiting: who, and Return N, which asks first.
struct ReturnRow: View {
  let row: GradeList.Return
  let open: (Opened) -> Void
  @Environment(Teacher.self) private var teacher
  @State private var asking = false

  var body: some View {
    HStack(spacing: 12) {
      Button {
        Task { open(Opened(assessment: row.id, student: await teacher.grade("firstDraft", row.id))) }
      } label: {
        VStack(alignment: .leading, spacing: 3) {
          Text(row.title).font(.headline).foregroundStyle(Color.ink)
          Text("\(row.date) · \(row.names)").font(.subheadline).foregroundStyle(Color.ink2).lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
      }
      .buttonStyle(RowPress())
      Button("Return \(row.drafts)") { asking = true }
        .buttonStyle(.bordered).tint(.actionOnTint).fontWeight(.semibold)
        .buttonBorderShape(.roundedRectangle(radius: 10))
        .accessibilityLabel("\(row.ask.button), \(row.title)")
        .confirmationDialog(row.ask.title, isPresented: $asking, titleVisibility: .visible) {
          Button(row.ask.button) { Task { await teacher.mark("returnAll", row.id) } }
        } message: {
          Text(row.ask.message)
        }
    }
    .padding(.vertical, 4)
  }
}
