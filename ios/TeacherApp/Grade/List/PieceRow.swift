import FullVisionKit
import SwiftUI
import TeacherKit

/// One assessment on the list: its name, what it is, when it is due and how its grading stands. A tap grades it; a quiz
/// says where it is graded. A swipe has Add Work and More; pressed and held, it opens all it can do.
struct PieceRow: View {
  let piece: Rules.PhonePiece
  /// On To Grade, where the number alone says it.
  let toGrade: Bool
  let open: (Opened) -> Void
  let show: (PieceSheet) -> Void
  @Environment(Teacher.self) private var teacher
  @State private var menu: Rules.PhonePieceMenu?
  @State private var quiz = false
  @State private var more = false
  /// What was picked on the More sheet, done once it has closed: one sheet can't open over another leaving.
  @State private var next: (() -> Void)?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      Button {
        if piece.isQuiz { quiz = true } else { open(Opened(assessment: piece.id.rawValue, waiting: piece.toGrade > 0)) }
      } label: {
        HStack(spacing: 12) {
          words.frame(maxWidth: .infinity, alignment: .leading)
          if toGrade { number }
        }
        .contentShape(.rect)
      }
      .buttonStyle(RowPress())
      if !piece.asking.isEmpty {
        Button(piece.asking, systemImage: "person.2") {
          show(.asking(piece))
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
      if menu?.offersScan == true {
        Button("Add Work", systemImage: "camera") { show(.addWork(piece.id.rawValue, nil)) }.tint(Color.action)
      }
    }
    .sheet(isPresented: $more, onDismiss: runNext) { moreSheet }
    .listRowSeparatorTint(Color.hairline)
    .alignmentGuide(.listRowSeparatorLeading) { $0[.leading] }
    .task(id: piece) {
      guard let openClass = teacher.openClass else { return }
      menu = (try? await teacher.door.rules.readPieceMenu(openClass, id: piece.id)) ?? nil
    }
    .confirmationDialog(piece.title, isPresented: $quiz, titleVisibility: .visible) {
      Button("Grade Everyone") { open(Opened(assessment: piece.id.rawValue)) }
    } message: {
      Text("\(Int(piece.toGrade)) to grade. A quiz is graded in its card on Assignments, on a computer.")
    }
  }

  /// The title, what it is, then when it is due and how its grading stands: the Mac's Assignments card, on a phone.
  private var words: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(piece.title).font(.headline).foregroundStyle(Color.ink)
      if !piece.chips.isEmpty {
        Flow(spacing: 6) { ForEach(piece.chips, id: \.self) { WorkChip(chip: $0) } }
      }
      WorkStanding(piece: piece, toGrade: toGrade)
    }
    .padding(.vertical, 4)
  }

  /// How many wait, in a box of its own, so a pile of 18 is told from one of 1 without reading.
  private var number: some View {
    Text("\(Int(piece.toGrade))")
      .font(.body.weight(.bold)).monospacedDigit()
      .foregroundStyle(Color.actionOnTint)
      .contentTransition(.numericText())
      .padding(.horizontal, 8).padding(.vertical, 5)
      .frame(minWidth: 40)
      .background(Color.said, in: .rect(cornerRadius: 9))
      .accessibilityLabel(piece.waiting)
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
      .navigationTitle(piece.title)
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

  private func choices(_ menu: Rules.PhonePieceMenu) -> [Choice] {
    var all: [Choice] = []
    if menu.toGrade > 0 {
      all.append(
        Choice(
          title: "Grade the \(Int(menu.toGrade)) Waiting", line: "Starts with \(menu.firstToGrade)", icon: "tray.full"
        ) {
          open(Opened(assessment: piece.id.rawValue, waiting: true))
        })
    }
    if menu.notIn > 0 {
      all.append(
        Choice(title: "Add Work for the \(Int(menu.notIn)) Not In", line: menu.notInNames, icon: "camera") {
          show(.addWork(piece.id.rawValue, nil))
        })
    }
    if menu.offersScan {
      all.append(
        Choice(title: "Split a Scan", line: "One PDF of everyone’s pages", icon: "doc.viewfinder") {
          show(.addWork(piece.id.rawValue, nil))
        })
    }
    if menu.offersWall {
      all.append(
        Choice(title: "Work Wall", line: "Everyone’s work side by side", icon: "square.grid.2x2") {
          open(Opened(assessment: piece.id.rawValue, wall: true))
        })
    }
    all.append(
      Choice(title: "Grade Everyone", line: "All \(Int(menu.everyone)), in roster order", icon: "pencil") {
        open(Opened(assessment: piece.id.rawValue))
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
  let piece: Rules.PhonePieceToReturn
  let open: (Opened) -> Void
  @Environment(Teacher.self) private var teacher
  @State private var asking = false

  var body: some View {
    HStack(spacing: 12) {
      Button {
        open(Opened(assessment: piece.id.rawValue, student: piece.first.rawValue))
      } label: {
        VStack(alignment: .leading, spacing: 3) {
          Text(piece.title).font(.headline).foregroundStyle(Color.ink)
          Text(piece.line).font(.subheadline).foregroundStyle(Color.ink2).lineLimit(2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(.rect)
      }
      .buttonStyle(RowPress())
      Button("Return \(piece.students.count)") { asking = true }
        .buttonStyle(.bordered).tint(.actionOnTint).fontWeight(.semibold)
        .buttonBorderShape(.roundedRectangle(radius: 10))
        .accessibilityLabel("\(piece.button), \(piece.title)")
        .confirmationDialog(piece.question, isPresented: $asking, titleVisibility: .visible) {
          Button(piece.button) { Task { await giveBack() } }
        } message: {
          Text(piece.message)
        }
    }
    .padding(.vertical, 4)
  }

  private func giveBack() async {
    guard let openClass = teacher.openClass else { return }
    _ = try? await teacher.door.returnGrades(openClass, assessmentId: piece.id, studentIds: piece.students)
  }
}
