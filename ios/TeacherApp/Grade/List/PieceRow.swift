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
      VStack(alignment: .leading, spacing: 8) {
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
          .buttonStyle(.bordered)
          .buttonBorderShape(.roundedRectangle(radius: 10))
          .tint(.revise)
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

  private var words: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(row.title).font(.headline).foregroundStyle(Color.ink)
      if row.waiting + row.notIn > 0 || row.done {
        Flow(spacing: 6) {
          if row.waiting > 0 { Pill(text: "\(row.waiting) to Grade", strong: true).transition(.opacity) }
          if row.notIn > 0 { Pill(text: "\(row.notIn) Not In").transition(.opacity) }
          if row.done { Pill(text: "All Graded").transition(.opacity) }
        }
      }
      Text(row.line).font(.subheadline).foregroundStyle(Color.ink2)
      // How much is graded; an empty bar says nothing, so none shows until the first grade.
      if row.progress > 0 {
        ProgressView(value: row.progress).tint(Color.action).accessibilityHidden(true)
      }
    }
  }

  private var more: some View {
    Menu {
      if let menu { items(menu) }
    } label: {
      Image(systemName: "ellipsis").font(.body.weight(.semibold)).foregroundStyle(Color.ink)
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

/// A count on a row.
struct Pill: View {
  let text: String
  var strong = false

  var body: some View {
    Text(text)
      .font(.footnote.weight(.semibold))
      .foregroundStyle(strong ? .white : Color.ink)
      .padding(.horizontal, 8)
      .padding(.vertical, 4)
      .background(strong ? Color.action : Color.page, in: .rect(cornerRadius: 6))
      .contentTransition(.numericText())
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
        VStack(alignment: .leading, spacing: 4) {
          Text(row.title).font(.headline).foregroundStyle(Color.ink)
          Text("\(row.drafts) \(row.drafts == 1 ? "draft" : "drafts")").font(.subheadline.weight(.semibold))
            .foregroundStyle(Color.ink)
          Text(row.names).font(.subheadline).foregroundStyle(Color.ink2).lineLimit(2)
          Text(row.line).font(.subheadline).foregroundStyle(Color.ink2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
      }
      .buttonStyle(RowPress())
      Button("Return \(row.drafts)") { asking = true }
        .buttonStyle(.borderedProminent)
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
