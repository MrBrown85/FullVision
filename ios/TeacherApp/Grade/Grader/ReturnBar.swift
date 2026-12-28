import FullVisionKit
import SwiftUI
import TeacherKit

/// The bar under a card: where its grade stands, For Revision or Take Back, and the button that returns it and goes on.
struct ReturnBar: View {
  let page: GradePage
  let card: Rules.PhoneGradeCard
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @Environment(\.dynamicTypeSize) private var size
  @State private var revising = false
  @State private var busy = false

  private var isLast: Bool { grading.pages.last == page }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if !card.bar.words.isEmpty { Text(card.bar.words).font(.subheadline.weight(.semibold)) }
      if !card.bar.stillSees.isEmpty { Text(card.bar.stillSees).font(.subheadline).foregroundStyle(Color.ink2) }
      if !card.bar.isOnItsWay { buttons }
    }
    .buttonBorderShape(.roundedRectangle(radius: 12))
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .background(.bar)
    .overlay(alignment: .top) { Color.hairline.frame(height: 0.5) }
    .sheet(isPresented: $revising) { RevisionSheet(page: page).environment(grading) }
  }

  private var buttons: some View {
    let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
    return layout {
      lead
      main
    }
  }

  @ViewBuilder private var lead: some View {
    if card.bar.mayRevise {
      button("For Revision") {
        Task {
          await grading.saveTyped()
          revising = true
        }
      }
    }
    if card.bar.isRevising {
      button(busy ? "Taking Back…" : "Take Back") {
        Task {
          busy = true
          if let cell = grading.cell(page) { grading.say((try? await teacher.door.takeBackRevision(cell)) ?? "") }
          busy = false
        }
      }
      .disabled(busy)
    }
    if card.bar.mayTakeBack { button("Take Back") { Task { await grading.takeBack() } } }
  }

  @ViewBuilder private var main: some View {
    switch card.bar.act {
    case .none: EmptyView()
    case .next: button(isLast ? "Finish" : "Next Student", prominent: true) { Task { await grading.next() } }
    case .waiting, .return:
      button(isLast ? "Return and Finish" : "Return and Next", prominent: true) {
        if card.bar.act == .waiting {
          grading.say("There’s nothing to return yet.")
        } else {
          Task { await grading.returnAndNext() }
        }
      }
    }
  }

  /// Return waits until something is graded: grey until then, and a press says so.
  @ViewBuilder private func button(_ title: String, prominent: Bool = false, action: @escaping () -> Void) -> some View
  {
    let waiting = prominent && card.bar.act == .waiting
    let face = Button(action: action) {
      Text(title).fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 28)
        .foregroundStyle(waiting ? Color.ink2 : prominent ? .white : Color.action)
    }
    .controlSize(.large)
    if prominent, !waiting { face.buttonStyle(.borderedProminent) } else { face.buttonStyle(.bordered) }
  }
}

/// Return for Revision: what to fix, by when, and which part of the work (teacher-mobile/revision-sheet.ts).
private struct RevisionSheet: View {
  let page: GradePage
  @Environment(Teacher.self) private var teacher
  @Environment(Grading.self) private var grading
  @Environment(\.dismiss) private var dismiss
  @State private var fix = ""
  @State private var dated = false
  @State private var by = Calendar.current.date(byAdding: .day, value: 7, to: .now) ?? .now
  @State private var row: Door.RowId?
  @State private var rows: [Rules.ReviseChoice] = []
  @State private var said = ""
  @State private var busy = false

  var body: some View {
    NavigationStack {
      Form {
        Section("What to Fix") {
          TextField("What to Fix", text: $fix, axis: .vertical).lineLimit(4...10).writingToolsBehavior(.disabled)
            .onChange(of: fix) { if fix.count > 2000 { fix = String(fix.prefix(2000)) } }
        }
        Section {
          Toggle("Revise By", isOn: $dated)
          if dated { DatePicker("Day", selection: $by, displayedComponents: .date) }
          if !rows.isEmpty {
            Picker("Revise", selection: $row) {
              ForEach(rows, id: \.rowId) { Text($0.name).tag($0.rowId) }
            }
          }
        }
        if !said.isEmpty { Message(text: said) }
      }
      .navigationTitle("Return for Revision")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("Return") { Task { await send() } }.disabled(busy).accessibilityLabel("Return for Revision")
        }
      }
    }
    .halfSheet()
    .task {
      guard let cell = grading.cell(page) else { return }
      rows = (try? await grading.rules.reviseChoices(cell)) ?? rows
    }
  }

  private func send() async {
    guard let cell = grading.cell(page) else { return }
    busy = true
    let day = dated ? by.formatted(.iso8601.year().month().day().dateSeparator(.dash)) : ""
    let answer = try? await teacher.door.askForRevision(cell, asks: .init(whatToFix: fix, reviseBy: day, rowId: row))
    busy = false
    said = answer ?? ""
    if answer == "" { dismiss() }
  }
}
