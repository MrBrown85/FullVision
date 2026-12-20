import FullVisionKit
import SwiftUI

/// One assessment on the list: what waits on it, its line, and ⋯. A tap grades it; a quiz says where it is graded.
struct PieceRow: View {
  let row: GradeList.Row
  let open: (Opened) -> Void
  let show: (PieceSheet) -> Void
  @Environment(Teacher.self) private var teacher
  @State private var menu: PieceMenu?
  @State private var quiz = false

  var body: some View {
    HStack(spacing: 8) {
      VStack(alignment: .leading, spacing: 4) {
        Button {
          if row.quiz { quiz = true } else { open(Opened(assessment: row.id, waiting: row.waiting > 0)) }
        } label: {
          words.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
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
      more
    }
    .padding(.vertical, 4)
    .listRowSeparatorTint(Color.hairline)
    .alignmentGuide(.listRowSeparatorLeading) { $0[.leading] }
    .task(id: row) { menu = await teacher.grade("menu", row.id) }
    .confirmationDialog(row.title, isPresented: $quiz, titleVisibility: .visible) {
      Button("Grade Everyone") { open(Opened(assessment: row.id)) }
    } message: {
      Text("\(row.waiting) to grade. A quiz is graded in its card on Assignments, on a computer.")
    }
  }

  /// The title, then its category's tag with what waits at the far edge, so the counts line up down the list. What is
  /// left goes beside the count where there is room, else under it; in the largest text, all of it goes under the tag.
  private var words: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(row.title).font(.headline).foregroundStyle(Color.ink)
      if row.tag != nil || !line("").characters.isEmpty {
        ViewThatFits(in: .horizontal) {
          beside(Text(line(" · ")))
          beside(Text(line("\n")))
          VStack(alignment: .leading, spacing: 5) {
            tag
            counts(Text(line(" · ")))
          }
        }
      }
    }
  }

  private func beside(_ words: Text) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      tag.lineLimit(1).fixedSize()
      Spacer(minLength: 0)
      counts(words).multilineTextAlignment(.trailing).fixedSize()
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

  private func counts(_ words: Text) -> some View {
    words.font(.footnote).foregroundStyle(Color.ink2).contentTransition(.numericText())
  }

  /// What waits, then the rest, with this between them.
  private func line(_ between: String) -> AttributedString {
    var waiting = AttributedString(row.waiting > 0 ? "\(row.waiting) to Grade" : "")
    waiting.foregroundColor = .action
    waiting.font = .footnote.weight(.semibold)
    let rest = [row.notIn > 0 ? "\(row.notIn) Not In" : "", row.graded, row.competencies].filter { !$0.isEmpty }
    return waiting + AttributedString((row.waiting > 0 && !rest.isEmpty ? between : "") + rest.joined(separator: " · "))
  }

  private var more: some View {
    Menu {
      if let menu { Section(menu.line) { items(menu) } }
    } label: {
      Image(systemName: "ellipsis").font(.body.weight(.semibold)).foregroundStyle(Color.ink2)
        .frame(width: 44, height: 44).contentShape(.rect)
    }
    .accessibilityLabel("More for \(row.title)")
  }

  @ViewBuilder private func items(_ menu: PieceMenu) -> some View {
    if menu.waiting > 0 {
      item("Grade the \(menu.waiting) Waiting", "Starts with \(menu.firstWaiting)", "tray.full") {
        open(Opened(assessment: row.id, waiting: true))
      }
    }
    if menu.notIn > 0 {
      item("Add Work for the \(menu.notIn) Not In", menu.notInNames, "camera") { show(.addWork(row.id, nil)) }
    }
    if menu.scan {
      item("Split a Scan", "One PDF of everyone’s pages", "doc.viewfinder") { show(.addWork(row.id, nil)) }
    }
    if menu.wall {
      item("Work Wall", "Everyone’s work side by side", "square.grid.2x2") {
        open(Opened(assessment: row.id, wall: true))
      }
    }
    item("Grade Everyone", "All \(menu.everyone), in roster order", "pencil") { open(Opened(assessment: row.id)) }
  }

  private func item(_ title: String, _ line: String, _ icon: String, action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Text(title)
      Text(line)
      Image(systemName: icon)
    }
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
