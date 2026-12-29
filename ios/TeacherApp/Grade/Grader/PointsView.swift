import FullVisionKit
import SwiftUI
import TeacherKit

/// Points: −, the score typed, +, and the percent under it.
struct PointsView: View {
  let page: GradePage
  let points: Rules.PhonePoints
  /// Who a refusal names.
  let called: String
  let locked: Bool
  @Environment(\.undoManager) private var undo
  @Environment(Grading.self) private var grading
  @State private var text = ""
  @FocusState private var typing: Bool

  var body: some View {
    Card {
      ForEach(points.names, id: \.self) { Text($0).font(.headline).padding(.bottom, 4) }
      HStack(spacing: 12) {
        step("minus", -1, "Minus 1")
        TextField("—", text: $text)
          .keyboardType(.decimalPad)
          .multilineTextAlignment(.center)
          .font(.title2.weight(.semibold))
          .focused($typing)
          .modifier(Field())
          .accessibilityLabel("Points for \(page.name), out of \(points.outOf)")
        Text("/ \(points.outOf)").font(.title3).foregroundStyle(Color.ink2)
        step("plus", 1, "Plus 1")
      }
      .padding(.top, 8)
      HStack(spacing: 8) {
        Text(points.percent).fontWeight(.semibold)
        if points.isBonus { Text("bonus") }
        Text(points.factored)
      }
      .font(.subheadline)
      .foregroundStyle(Color.ink2)
      .frame(maxWidth: .infinity)
      .padding(.top, 8)
    }
    .disabled(locked)
    .onAppear {
      text = points.text
      if grading.typesNext, grading.at == page.id { (typing, grading.typesNext) = (true, false) }
    }
    .onChange(of: grading.at) {
      if grading.typesNext, grading.at == page.id { (typing, grading.typesNext) = (true, false) }
    }
    .onChange(of: points.text) { if !typing { text = points.text } }
    .onChange(of: text) {
      if typing, text != points.text { grading.type("\(page.id)/points", text) { [text] in await save(text) } }
    }
    .onChange(of: typing) { if !typing { Task { await commit() } } }
    .toolbar {
      if typing {
        ToolbarItemGroup(placement: .keyboard) {
          Spacer()
          Button(grading.isLast ? "Done" : "Next Student") { Task { await next() } }.fontWeight(.semibold)
        }
      }
    }
  }

  private func step(_ icon: String, _ by: Int, _ label: String) -> some View {
    Button {
      Task {
        let saved = await grading.save(page) { rules, cell, _ in try await rules.phoneScoreStepped(cell, by: by) }
        grading.offerUndo(saved?.change, undo, "Points")
      }
    } label: {
      Image(systemName: icon).foregroundStyle(Color.ink).modifier(Square())
    }
    .buttonStyle(.plain)
    .accessibilityLabel(label)
  }

  private func save(_ text: String) async -> Bool {
    let saved = await grading.save(page) { rules, cell, _ in
      try await rules.phoneScoreLeft(cell, text: text, called: called)
    }
    grading.offerUndo(saved?.change, undo, "Points")
    return saved != nil
  }

  /// Saved, and the box shows the score that stands.
  private func commit() async {
    await grading.saveTyped()
    await grading.read(page)
    text = grading.cards[page.id]?.points?.text ?? text
  }

  private func next() async {
    await commit()
    guard !grading.isLast else {
      typing = false
      return
    }
    grading.typesNext = true
    await grading.next()
  }
}

/// Complete or Incomplete; the one chosen, tapped again, is taken off.
struct CompletionView: View {
  let page: GradePage
  let mark: Rules.PhoneMark
  let locked: Bool
  @Environment(Grading.self) private var grading
  @Environment(\.undoManager) private var undo

  var body: some View {
    Card {
      HStack(spacing: 10) {
        button(.complete, "Complete", "checkmark", LevelLook(3))
        button(.incomplete, "Incomplete", "xmark", LevelLook(1))
      }
    }
    .disabled(locked)
  }

  private func button(_ value: Rules.PhoneMark, _ title: String, _ icon: String, _ look: LevelLook) -> some View {
    Button {
      Task {
        let saved = await grading.save(page) { rules, cell, _ in
          try await rules.phoneMarkPicked(cell, isComplete: value == .complete)
        }
        grading.offerUndo(saved?.change, undo, "Completion")
      }
    } label: {
      Label(title, systemImage: icon).font(.headline)
        .foregroundStyle(mark == value ? .white : Color.ink)
        .frame(maxWidth: .infinity, minHeight: 52)
        .background(mark == value ? look.text : Color.page, in: .rect(cornerRadius: 10))
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(mark == value ? .isSelected : [])
  }
}
