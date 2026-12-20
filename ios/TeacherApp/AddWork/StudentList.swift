import FullVisionKit
import SwiftUI

/// The students and what waits to be added for each, with Add Work for N Students under them. `onlyWaiting`: those with
/// something to add, to check before adding.
struct StudentList<Top: View>: View {
  let work: AddWork
  let sheet: Waiting
  var onlyWaiting = false
  @ViewBuilder let top: Top
  /// The student whose pages are being chosen.
  @State private var adding: String?
  @State private var source: PageSource?
  @State private var moving: Moving?
  @State private var replacing: Waiting.Conflict?
  @State private var replacingFor = ""

  struct Moving: Identifiable {
    let piece: String, from: String
    var id: String { piece }
  }

  var body: some View {
    List {
      if let words = work.refused ?? (sheet.said.isEmpty ? nil : sheet.said) { Message(text: words) }
      top
      Section {
        ForEach(onlyWaiting ? sheet.rows.filter { !$0.pieces.isEmpty } : sheet.rows) { row in
          StudentRow(
            row: row, work: work, pick: { (adding, source) = (row.id, $0) },
            move: { moving = Moving(piece: $0, from: row.id) },
            replace: { (replacingFor, replacing) = (row.id, row.conflict) })
        }
      } header: {
        Text(work.shared.isEmpty ? "Students" : "One Student’s Pages").foregroundStyle(Color.ink2)
      }
    }
    .scrollContentBackground(.hidden)
    .background(Color.page)
    .disabled(work.adding != nil)
    .safeAreaInset(edge: .bottom) { if sheet.ready > 0 || work.adding != nil { addBar } }
    .pageSource($source) { files, straightening in
      if let adding { await work.add(files, to: adding, straightening: straightening) }
    }
    .modifier(ReplaceAsk(about: $replacing) { Task { await work.choose(replacingFor, "replace") } })
    .sheet(item: $moving) { moving in
      PickStudent(title: "Move To…", students: sheet.rows.filter { $0.id != moving.from }) { to in
        Task { await work.move(moving.piece, from: moving.from, to: to) }
      }
    }
  }

  private var addBar: some View {
    Button {
      Task { await work.add() }
    } label: {
      Text(work.adding ?? sheet.label).fontWeight(.semibold).monospacedDigit().frame(maxWidth: .infinity, minHeight: 28)
    }
    .buttonStyle(.borderedProminent)
    .controlSize(.large)
    .disabled(work.adding != nil || work.reading != nil)
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(.bar)
  }
}

private struct StudentRow: View {
  let row: Waiting.Row
  let work: AddWork
  let pick: (PageSource) -> Void
  let move: (String) -> Void
  let replace: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(row.name).font(.headline)
          Text(row.onPaper ? "Handed in on paper when you press Add Work" : row.already).font(.subheadline)
            .foregroundStyle(Color.ink2)
        }
        .accessibilityElement(children: .combine)
        Spacer(minLength: 8)
        add
      }
      ForEach(row.pieces) { piece in waiting(piece) }
      if !row.choices.isEmpty { choices }
      if row.choice == "replace", let words = row.conflict?.warning, !words.isEmpty {
        Text(words).font(.subheadline).foregroundStyle(Color.missing)
      }
      if !row.note.isEmpty { Text(row.note).font(.subheadline) }
    }
    .foregroundStyle(Color.ink)
  }

  @ViewBuilder private var add: some View {
    if !work.shared.isEmpty {
      Button {
        Task { await work.addShared(to: row.id) }
      } label: {
        Image(systemName: "plus").frame(width: 44, height: 44).contentShape(.rect)
      }
      .buttonStyle(.borderless)
      .accessibilityLabel("Add for \(row.first)")
    } else {
      Menu {
        PageSourceItems(pick: pick)
        if row.had == "none", row.pieces.isEmpty {
          Button("On Paper", systemImage: row.onPaper ? "checkmark" : "tray.and.arrow.down") {
            Task { await work.onPaper(row.id, !row.onPaper) }
          }
        }
      } label: {
        Image(systemName: "plus").frame(width: 44, height: 44).contentShape(.rect)
      }
      .accessibilityLabel("Add for \(row.first)")
    }
  }

  private func waiting(_ piece: Waiting.Piece) -> some View {
    HStack(spacing: 12) {
      Thumb(page: work.pages[piece.key])
      Text(piece.what).font(.subheadline)
      Spacer(minLength: 0)
      Menu {
        Button("Move To…", systemImage: "arrow.right") { move(piece.id) }
        Button("Take Off", systemImage: "xmark") { Task { await work.takeOff(row.id, piece.id) } }
      } label: {
        Image(systemName: "ellipsis").frame(width: 44, height: 44).contentShape(.rect)
      }
      .accessibilityLabel("\(piece.what), for \(row.first)")
    }
  }

  private static let words = ["add": "Add as More Pages", "replace": "Replace Them", "skip": "Skip"]

  private var choices: some View {
    VStack(alignment: .leading, spacing: 4) {
      ForEach(row.choices, id: \.self) { choice in
        PickRow(title: Self.words[choice] ?? choice, isOn: row.choice == choice, one: true) {
          guard choice != row.choice else { return }
          // Replace Them deletes what is in, so it asks first.
          if choice == "replace", row.conflict?.warning.isEmpty == false { return replace() }
          Task { await work.choose(row.id, choice) }
        }
        .frame(minHeight: 44)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel("What to do with \(row.first)’s work")
  }
}

/// The class's students, to choose one.
struct PickStudent: View {
  let title: String
  let students: [Waiting.Row]
  let picked: (String) -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      List(students) { student in
        Button(student.name) {
          picked(student.id)
          dismiss()
        }
        .foregroundStyle(Color.ink)
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
  }
}
