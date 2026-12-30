import FullVisionKit
import StudentAPI
import SwiftUI

/// A question's scales, its day and its order.
extension QuestionSection {
  // MARK: Scales

  func tile(
    _ title: String, isOn: Bool, look: LevelLook? = nil, says: String? = nil, _ press: @escaping () -> Void
  ) -> some View {
    Button(action: press) {
      Text(title).font(.subheadline.weight(.semibold)).multilineTextAlignment(.center)
        .foregroundStyle(isOn ? look?.text ?? .white : Color.ink)
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: 44, maxHeight: .infinity)
        .background(isOn ? look?.tint ?? .action : Color.page, in: .rect(cornerRadius: 12))
        .overlay {
          RoundedRectangle(cornerRadius: 12).stroke(isOn ? look?.line ?? .action : .hairline, lineWidth: isOn ? 2 : 1)
        }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(says ?? title)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .sensoryFeedback(.selection, trigger: isOn)
  }

  var rating: some View {
    let now: Int? = if case .rating(let number) = answering.answer(question) { number } else { nil }
    let (low, high) = (question.options?.low?.trimmed ?? "", question.options?.high?.trimmed ?? "")
    return VStack(spacing: 6) {
      Columns {
        ForEach(1...question.ratings, id: \.self) { number in
          let end = number == 1 ? low : number == question.ratings ? high : ""
          tile("\(number)", isOn: now == number, says: end.isEmpty ? nil : "\(number), \(end)") {
            answering.set(now == number ? nil : .rating(number), for: question)
          }
        }
      }
      if !low.isEmpty || !high.isEmpty {
        HStack(alignment: .top) {
          Text(low)
          Spacer()
          Text(high).multilineTextAlignment(.trailing)
        }
        .font(.footnote).foregroundStyle(Color.ink2).accessibilityHidden(true)
      }
    }
  }

  var likert: some View {
    let pairs: [String: String] = if case .likert(let pairs) = answering.answer(question) { pairs } else { [:] }
    return ForEach(question.statements, id: \.self) { statement in
      VStack(alignment: .leading, spacing: 8) {
        Text(statement)
        Columns(spacing: 6) {
          ForEach(question.choices, id: \.self) { choice in
            tile(choice, isOn: pairs[statement] == choice) {
              var pairs = pairs
              pairs[statement] = pairs[statement] == choice ? nil : choice
              answering.set(.likert(pairs), for: question)
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(statement)
      }
      .padding(.vertical, 4)
    }
  }

  /// Read when it is needed, never kept from the last time the screen was drawn: a letter typed since would be lost.
  var scaled: (levels: [String: Int], why: [String: String]) {
    if case .scale(let levels, let why) = answering.answer(question) { (levels, why) } else { ([:], [:]) }
  }

  var scales: some View {
    ForEach(question.cores, id: \.self) { id in
      VStack(alignment: .leading, spacing: 8) {
        if let core = Core.named(id) {
          Text(core.name).fontWeight(.semibold).accessibilityAddTraits(.isHeader)
          Text(core.line).font(.subheadline).foregroundStyle(Color.ink2)
        }
        Columns(spacing: 6) {
          ForEach(Array(question.steps.enumerated()), id: \.offset) { at, step in
            tile(step, isOn: scaled.levels[id] == at + 1, look: LevelLook(at + 1)) {
              var now = scaled
              now.levels[id] = now.levels[id] == at + 1 ? nil : at + 1
              answering.set(.scale(now.levels, why: now.why), for: question)
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Core.named(id)?.name ?? prompt)
        Text("Why? One sentence.").font(.subheadline).accessibilityHidden(true)
        box(
          "Why? One sentence.",
          Binding {
            scaled.why[id] ?? ""
          } set: { new in
            var now = scaled
            now.why[id] = new
            answering.set(.scale(now.levels, why: now.why), for: question)
          }, most: 1000)
      }
      .padding(.vertical, 4)
    }
  }

  // MARK: A day, and an order

  @ViewBuilder var date: some View {
    if let day = Day(text.wrappedValue) {
      HStack {
        DatePicker(
          "Your Day",
          selection: Binding {
            day.date
          } set: {
            text.wrappedValue = Day($0).iso
          }, displayedComponents: .date
        )
        .labelsHidden()
        Spacer()
        Button("Clear") { answering.set(nil, for: question) }.buttonStyle(.borderless)
      }
    } else {
      Button("Choose Day", systemImage: "calendar") { text.wrappedValue = Day.today.iso }.buttonStyle(.bordered)
    }
  }

  var ranking: some View {
    let order: [String] =
      if case .ranking(let order) = answering.answer(question) { question.ranked(order) } else { question.choices }
    let move = { (from: IndexSet, to: Int) in
      var order = order
      order.move(fromOffsets: from, toOffset: to)
      answering.set(.ranking(order), for: question)
    }
    return ForEach(Array(order.enumerated()), id: \.element) { at, choice in
      HStack(spacing: 12) {
        Text("\(at + 1)").fontWeight(.bold).foregroundStyle(Color.action).monospacedDigit()
        Text(choice)
        Spacer(minLength: 0)
        Image(systemName: "line.3.horizontal").foregroundStyle(Color.quietMark).accessibilityHidden(true)
      }
      .accessibilityElement(children: .combine)
      .accessibilityActions {
        if at > 0 { Button("Move Up") { move([at], at - 1) } }
        if at < order.count - 1 { Button("Move Down") { move([at], at + 2) } }
      }
    }
    .onMove(perform: move)
  }
}
