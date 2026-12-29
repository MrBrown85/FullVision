import FullVisionKit
import SwiftUI
import TeacherKit

/// The students and what waits to be added for each, with Add Work for N Students under them. `isCheck`: only those with
/// something to add, the scan's pieces among them, to check before adding.
struct StudentList<Top: View>: View {
  let work: AddWork
  let page: Rules.AddWorkPage
  var isCheck = false
  @ViewBuilder let top: Top
  /// The student whose pages are being chosen.
  @State private var adding: Door.StudentId?
  @State private var source: PageSource?
  @State private var moving: Moving?

  struct Moving: Identifiable {
    let id: String
    let from: Door.StudentId?
  }

  var body: some View {
    List {
      ForEach([work.refused ?? "", page.after].filter { !$0.isEmpty }, id: \.self) { Message(text: $0) }
      if page.isWorkMissing { notRead }
      if let nobody = page.nobody { nobodyHere(nobody) } else { top }
      if !page.waiting.isEmpty { waiting }
      if page.nobody == nil { students }
    }
    .scrollContentBackground(.hidden)
    .background(Color.page)
    .disabled(work.isAdding)
    .safeAreaInset(edge: .bottom) { if !page.button.isOff || work.isAdding { addBar } }
    .pageSource($source) { files, straightening in
      if let adding { await work.add(files, to: adding, straightening: straightening) }
    }
    .sheet(item: $moving) { moving in
      PickStudent(title: "Move To…", students: page.rows.filter { $0.studentId != moving.from }) { to in
        Task { await work.move(moving.id, to: to) }
      }
    }
    .sheet(item: Bindable(work.talking).asked) { TalkSheet(asked: $0, talking: work.talking) }
  }

  private var students: some View {
    Section {
      ForEach(isCheck ? page.rows.filter { !$0.own.files.isEmpty } : page.rows, id: \.studentId) { row in
        StudentRow(
          row: row, work: work, pick: { (adding, source) = (row.studentId, $0) },
          move: { moving = Moving(id: $0, from: row.studentId) })
      }
    } header: {
      Text(work.shared.isEmpty ? "Students" : "One Student’s Pages").foregroundStyle(Color.ink2)
    }
  }

  /// Pages with nobody to go to: their student has left the class, or they didn't fit.
  private var waiting: some View {
    Section {
      ForEach(page.waiting, id: \.id) { file in
        FileLine(work: work, id: file.id, name: file.name, pages: file.pages, who: "") {
          moving = Moving(id: file.id, from: nil)
        }
        ForEach([file.why, file.note].filter { !$0.isEmpty }, id: \.self) { Text($0).font(.subheadline) }
      }
    } header: {
      Text(Rules.AddWorkLabels.waiting).foregroundStyle(Color.ink2)
    }
  }

  private var notRead: some View {
    Section {
      Message(text: Rules.AddWorkLabels.workNotRead)
      Button(Rules.AddWorkLabels.tryAgain) { Task { await work.lookForAdded() } }
    }
  }

  private func nobodyHere(_ nobody: Rules.NobodyHere) -> some View {
    Section {
      Text(nobody.title).font(.headline)
      if !nobody.hint.isEmpty { Text(nobody.hint) }
      if nobody.canTryAgain { Button(Rules.AddWorkLabels.tryAgain) { Task { await work.lookForAdded() } } }
    }
  }

  private var addBar: some View {
    Button {
      Task { await work.add(checked: isCheck) }
    } label: {
      Text(work.adding ?? page.button.words).fontWeight(.semibold).monospacedDigit()
        .frame(maxWidth: .infinity, minHeight: 28)
    }
    .buttonStyle(.borderedProminent)
    .controlSize(.large)
    .disabled(work.isAdding || work.reading != nil)
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .background(.bar)
  }
}

private struct StudentRow: View {
  let row: Rules.WorkRow
  let work: AddWork
  let pick: (PageSource) -> Void
  let move: (String) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(row.name).font(.headline)
          Text(row.paper == .set ? Rules.AddWorkLabels.paperSet : row.own.alreadyIn).font(.subheadline)
            .foregroundStyle(Color.ink2)
        }
        .accessibilityElement(children: .combine)
        Spacer(minLength: 8)
        add
      }
      ForEach(row.own.files) { file in
        FileLine(work: work, id: file.id, name: file.name, pages: file.pages, who: row.shortName) { move(file.id) }
      }
      if !row.own.choices.isEmpty { choices }
      if !row.own.warning.isEmpty {
        Text(row.own.warning).font(.subheadline).foregroundStyle(Color.missing)
      }
      ForEach([row.own.said, row.note].filter { !$0.isEmpty }, id: \.self) { Text($0).font(.subheadline) }
      if let again = row.own.tryAgain {
        Button(Rules.AddWorkLabels.tryAgain) { Task { await work.addAgain(row.studentId) } }
          .buttonStyle(.bordered).tint(.actionOnTint).disabled(again.isOff)
      }
    }
    .foregroundStyle(Color.ink)
  }

  @ViewBuilder private var add: some View {
    if !work.shared.isEmpty {
      Button {
        Task { await work.addShared(to: row.studentId) }
      } label: {
        Image(systemName: "plus").frame(width: 44, height: 44).contentShape(.rect)
      }
      .buttonStyle(.borderless)
      .accessibilityLabel("Add for \(row.shortName)")
    } else {
      Menu {
        PageSourceItems(pick: pick)
        if let paper = row.paper {
          Button("On Paper", systemImage: paper == .set ? "checkmark" : "tray.and.arrow.down") {
            Task { await work.pressPaper(row.studentId) }
          }
        }
      } label: {
        Image(systemName: "plus").frame(width: 44, height: 44).contentShape(.rect)
      }
      .accessibilityLabel("Add for \(row.shortName)")
    }
  }

  private var choices: some View {
    VStack(alignment: .leading, spacing: 4) {
      ForEach(row.own.choices, id: \.id) { choice in
        PickRow(title: choice.name, isOn: row.own.chosen == choice.id, one: true) {
          if choice.id != row.own.chosen { Task { await work.choose(row.studentId, choice.id) } }
        }
        .frame(minHeight: 44)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.own.choicesFor)
  }
}

/// Waiting pages, with what can be done with them.
private struct FileLine: View {
  let work: AddWork
  let id: String, name: String, pages: String
  /// The student they are on. "" for nobody.
  let who: String
  let move: () -> Void

  var body: some View {
    // A piece of a scan has its pages in its name.
    let what = name.hasPrefix("Scan,") || pages.isEmpty ? name : "\(name) · \(pages)"
    HStack(spacing: 12) {
      Thumb(image: work.thumb(ofFile: id))
      Text(what).font(.subheadline)
      Spacer(minLength: 0)
      Menu {
        Button("Move To…", systemImage: "arrow.right", action: move)
        Button("Take Off", systemImage: "xmark") { Task { await work.takeOff(id) } }
      } label: {
        Image(systemName: "ellipsis").frame(width: 44, height: 44).contentShape(.rect)
      }
      .accessibilityLabel(who.isEmpty ? what : "\(what), for \(who)")
    }
  }
}

/// The class's students, to choose one.
struct PickStudent: View {
  let title: String
  let students: [Rules.WorkRow]
  let picked: (Door.StudentId) -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      List(students, id: \.studentId) { student in
        Button(student.name) {
          picked(student.studentId)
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
