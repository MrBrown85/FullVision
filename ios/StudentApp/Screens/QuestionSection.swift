import FullVisionKit
import StudentAPI
import SwiftUI

/// One question and what answers it. Pressing a chosen answer again takes it back.
struct QuestionSection: View {
  let answering: Answering
  let part: ReflectionPart
  let question: Question
  let typing: FocusState<Bool>.Binding

  var body: some View {
    Section {
      head.id(question.id)
      switch question.kind {
      case "text": textBox
      case "short_set": boxes
      case "choice": choices
      case "goal_status": picks(question.choices.map { ($0, $0) })
      case "core_pick": cores
      case "scale4": scales
      case "rating": rating
      case "date": date
      case "ranking": ranking
      case "likert": likert
      default: EmptyView()
      }
    }
    .listRowSeparator(.hidden)
    .listRowBackground(question.isSection ? Color.clear : Color.white)
  }

  var prompt: String { answering.prompt(question, in: part) }

  var head: some View {
    VStack(alignment: .leading, spacing: 4) {
      if question.isPrivate {
        Label("Only your teacher sees this", systemImage: "lock.fill").font(.footnote.weight(.semibold))
          .foregroundStyle(Color(hex: 0x7A5900))
      }
      let star = Text(question.isRequired ? " *" : "").foregroundStyle(Color.missing)
      Text("\(prompt)\(question.options?.optional == true ? " (Optional)" : "")\(star)").font(
        question.isSection ? .title3.bold() : .headline)
      if !question.subtitle.isEmpty { Text(question.subtitle).font(.subheadline).foregroundStyle(Color.ink2) }
      if question.kind == "ranking" {
        Text("Touch and hold an item, then drag it up or down.").font(.subheadline).foregroundStyle(Color.ink2)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      [
        question.isPrivate ? "Only your teacher sees this." : "", prompt, question.isRequired ? "(required)" : "",
        question.subtitle,
      ]
      .filter { !$0.isEmpty }.joined(separator: " ")
    )
    .accessibilityAddTraits(.isHeader)
  }

  // MARK: Words

  /// `most`: what the server takes (Question.fitted).
  func box(_ name: String, _ text: Binding<String>, most: Int, oneLine: Bool = false) -> some View {
    Fitting(most: most, text: text) { TextField("", text: $0, axis: oneLine ? .horizontal : .vertical).focused(typing) }
      .lineLimit(oneLine ? 1...1 : 3...12)
      .modifier(Field())
      .accessibilityLabel(name)
  }

  var text: Binding<String> {
    Binding {
      if case .text(let text) = answering.answer(question) { text } else { "" }
    } set: {
      answering.set(.text($0), for: question)
    }
  }

  @ViewBuilder var textBox: some View {
    box(prompt, text, most: 2000, oneLine: question.options?.long == false)
    if let starters = question.options?.starters, !starters.isEmpty {
      Flow {
        ForEach(starters, id: \.self) { starter in
          Button(starter) {
            let words = starter.replacing(/…$/, with: "").trimmed + " "
            text.wrappedValue = text.wrappedValue.trimmed.isEmpty ? words : text.wrappedValue.trimmed + "\n" + words
            typing.wrappedValue = true
          }
          .buttonStyle(.bordered)
          .font(.subheadline)
        }
      }
    }
  }

  var boxes: some View {
    ForEach(Array(question.boxes.enumerated()), id: \.offset) { at, label in
      VStack(alignment: .leading, spacing: 4) {
        if !label.isEmpty { Text(label).font(.subheadline).accessibilityHidden(true) }
        box(
          label.isEmpty ? prompt : label,
          Binding {
            said[at]
          } set: { new in
            var all = said
            all[at] = new
            answering.set(.boxes(all), for: question)
          }, most: 300, oneLine: true)
      }
    }
  }
  var said: [String] {
    var all: [String] = if case .boxes(let all) = answering.answer(question) { all } else { [] }
    while all.count < question.boxes.count { all.append("") }
    return all
  }

  // MARK: One of a list, or some of it

  func row(_ title: String, isOn: Bool, one: Bool, _ press: @escaping () -> Void) -> some View {
    PickRow(title: title, isOn: isOn, one: one, press: press)
  }

  func picks(_ list: [(value: String, name: String)]) -> some View {
    ForEach(list, id: \.value) { value, name in
      row(name, isOn: text.wrappedValue == value, one: true) {
        answering.set(text.wrappedValue == value ? nil : .text(value), for: question)
      }
    }
  }

  var cores: some View {
    let allowed = question.cores == [""] ? Core.order : question.cores
    let groups = ["Communication", "Thinking", "Personal & Social"].map { group in
      Core.all.filter { $0.group == group && allowed.contains($0.id) }
    }
    return ForEach(groups.filter { !$0.isEmpty }, id: \.first!.group) { group in
      Text(group[0].group).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
      picks(group.map { ($0.id, $0.name) })
    }
  }

  var picked: (choices: [String], other: String?) {
    if case .choice(let picked, let other) = answering.answer(question) { (picked, other) } else { ([], nil) }
  }
  func pick(_ choice: String) {
    var (choices, other) = picked
    let isOn = choices.contains(choice)
    if question.takesOne {
      (choices, other) = (isOn ? [] : [choice], nil)
    } else if isOn {
      choices.removeAll { $0 == choice }
    } else {
      choices.append(choice)
    }
    answering.set(.choice(choices, other: other), for: question)
  }
  func pickOther(_ on: Bool) {
    answering.set(.choice(question.takesOne && on ? [] : picked.choices, other: on ? "" : nil), for: question)
  }

  @ViewBuilder var choices: some View {
    let list = answering.choices(question)
    let hasOther = question.options?.other == true
    if question.options?.dropdown == true {
      // "" is nothing chosen, and no choice is empty; Other is a choice of its own kind.
      Picker(
        "Your Answer",
        selection: Binding<String?> {
          picked.other != nil ? nil : picked.choices.first ?? ""
        } set: { new in
          if let new {
            answering.set(new.isEmpty ? nil : .choice([new], other: nil), for: question)
          } else {
            pickOther(true)
          }
        }
      ) {
        Text("Choose One").tag(String?.some(""))
        ForEach(list, id: \.self) { Text($0).tag(String?.some($0)) }
        if hasOther { Text("Other").tag(String?.none) }
      }
      .pickerStyle(.menu)
    } else {
      ForEach(list, id: \.self) { choice in
        row(choice, isOn: picked.choices.contains(choice), one: question.takesOne) { pick(choice) }
      }
      if hasOther { row("Other", isOn: picked.other != nil, one: question.takesOne) { pickOther(picked.other == nil) } }
    }
    if hasOther, picked.other != nil {
      box(
        "Your other answer",
        Binding {
          picked.other ?? ""
        } set: {
          answering.set(.choice(picked.choices, other: $0), for: question)
        }, most: 60, oneLine: true)
    }
  }
}
