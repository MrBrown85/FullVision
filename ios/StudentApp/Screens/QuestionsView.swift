import StudentAPI
import SwiftUI

/// Answering a reflection: a page for each part, then sent.
struct QuestionsView: View {
  @Bindable var answering: Answering
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack(path: $answering.path) {
      Group {
        switch answering.step {
        case .opening: ProgressView("Opening your questions…").frame(maxWidth: .infinity, maxHeight: .infinity)
        case .refused(let words):
          ContentUnavailableView {
            Label("This Didn’t Open", systemImage: "exclamationmark.bubble")
          } description: {
            Text(words)
          } actions: {
            Button("Close") { dismiss() }.buttonStyle(.borderedProminent)
          }
        case .asking: PartView(answering: answering, at: 0)
        case .sent: SentView(answering: answering)
        }
      }
      .background(Color.page)
      .navigationTitle(answering.title)
      .navigationBarTitleDisplayMode(.inline)
      .navigationDestination(for: Int.self) { PartView(answering: answering, at: $0) }
      .toolbar {
        if answering.step != .sent {
          ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        }
      }
    }
    .presentationSizing(.page)
    .onDisappear { answering.keep() }
  }
}

private struct SentView: View {
  let answering: Answering
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var shown = false

  var body: some View {
    ScrollView {
      VStack(spacing: 16) {
        Image(systemName: "checkmark.circle.fill").font(.system(size: 64)).foregroundStyle(LevelLook(3).line)
          .symbolEffect(.bounce, value: shown).accessibilityHidden(true)
        Text("Sent to Your Teacher").font(.title.bold()).accessibilityAddTraits(.isHeader)
        Text("Thanks" + (session.firstName.isEmpty ? "" : ", " + session.firstName) + ".")
        if answering.goesHome { Text("Talk with your family about what you wrote. It will be part of your report.") }
        if session.demo != nil { Text("This is Demo Mode. Nothing was sent.").font(.footnote).foregroundStyle(Color.ink2) }
        BigButton("Done", systemImage: "checkmark", prominent: true) { dismiss() }.padding(.top, 8)
      }
      .multilineTextAlignment(.center)
      .padding(24)
      .padding(.top, 40)
      .frame(maxWidth: 520)
      .frame(maxWidth: .infinity)
    }
    .sensoryFeedback(.success, trigger: shown)
    .onAppear {
      shown = true
      AccessibilityNotification.Announcement("Sent to Your Teacher").post()
    }
  }
}

/// One part's questions, with how many are answered and the way on at the bottom.
private struct PartView: View {
  let answering: Answering
  let at: Int
  @FocusState private var typing: Bool

  private var part: ReflectionPart { answering.parts[at] }
  private var next: ReflectionPart? { at + 1 < answering.parts.count ? answering.parts[at + 1] : nil }

  var body: some View {
    ScrollViewReader { scroller in
      Form {
        intro
        ForEach(Array(answering.groups(part).enumerated()), id: \.offset) { _, group in
          heading(group)
          if !group.hasNothing {
            ForEach(group.questions, id: \.id) { QuestionSection(answering: answering, part: part, question: $0, typing: $typing) }
          }
        }
      }
      .listSectionSpacing(16)
      .scrollContentBackground(.hidden)
      .background(Color.page)
      .scrollDismissesKeyboard(.interactively)
      .task(id: answering.bringUp) {
        guard let id = answering.bringUp, part.questions.contains(where: { $0.id == id }) else { return }
        try? await Task.sleep(for: .milliseconds(350))
        withAnimation { scroller.scrollTo(id, anchor: .top) }
        answering.bringUp = nil
      }
    }
    .navigationTitle(part.kind == "goal_checkin" ? "My Goals" : part.title)
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItemGroup(placement: .keyboard) {
        Spacer()
        Button("Done") { typing = false }.fontWeight(.semibold)
      }
    }
    .safeAreaInset(edge: .bottom) { if !typing { bar } }
  }

  private var bar: some View {
    let count = answering.count
    return VStack(spacing: 10) {
      if let message = answering.message { Message(text: message).padding(.top, -12).frame(maxWidth: .infinity, alignment: .leading) }
      if count.all > 0 {
        ProgressView(value: Double(count.done), total: Double(count.all)) {
          Text("\(count.done) of \(count.all) answered").font(.footnote).foregroundStyle(Color.ink2)
        }
        .animation(.snappy, value: count.done)
      }
      if let next {
        BigButton("Next: " + (next.kind == "goal_checkin" ? "My Goals" : next.title), systemImage: "arrow.right", prominent: true) {
          answering.path.append(at + 1)
        }
      } else {
        BigButton("Send to My Teacher", systemImage: "paperplane", prominent: true, busy: answering.isSending) {
          Task { await answering.send() }
        }
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .frame(maxWidth: 720)
    .frame(maxWidth: .infinity)
    .background(.bar)
  }

  @ViewBuilder private var intro: some View {
    let theme = part.theme?.trimmed ?? ""
    if part.kind == "core_reflection" {
      banner {
        VStack(alignment: .leading, spacing: 6) {
          if !kicker.isEmpty { Text(kicker).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2) }
          Text(theme.isEmpty ? part.title : theme).font(.title2.bold()).accessibilityAddTraits(.isHeader)
          Text("This is about you, not your marks. Your family will see what you write here.")
        }
      }
    } else if part.kind == "custom", !theme.isEmpty {
      banner { Text(theme) }
    }
  }
  /// Words above the cards, in the page's own type rather than a list header's.
  private func banner(@ViewBuilder _ words: () -> some View) -> some View {
    Section {} header: { words().font(.body).foregroundStyle(Color.ink).textCase(nil).frame(maxWidth: .infinity, alignment: .leading) }
  }
  /// "Personal & Social · Grade 8"
  private var kicker: String {
    let groups = Set(part.questions.filter { $0.kind == "scale4" }.flatMap { $0.core_ids ?? [] }.compactMap { Core.named($0)?.group })
    return [groups.count == 1 ? groups.first! : "", part.grade.map { "Grade \($0)" } ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
  }

  @ViewBuilder private func heading(_ group: Answering.Group) -> some View {
    switch group.kind {
    case .plain: EmptyView()
    case .core: banner { CardTitle("My Core Competency Goal") }
    case .course(let goal):
      Section {
        VStack(alignment: .leading, spacing: 8) {
          Text("My \(answering.course) Goal").font(.title3.bold()).accessibilityAddTraits(.isHeader)
          if group.hasNothing {
            Text("You haven’t written a \(answering.course) goal yet, so there is nothing to check on here.")
          } else {
            Text(Day(goal?.at).map { "You wrote in \($0.month)" } ?? "You wrote").font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
            Said(text: goal?.text ?? "")
          }
        }
      }
    }
  }
}

/// One question and what answers it. Pressing a chosen answer again takes it back.
private struct QuestionSection: View {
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

  private var prompt: String { answering.prompt(question, in: part) }

  private var head: some View {
    VStack(alignment: .leading, spacing: 4) {
      if question.isPrivate {
        Label("Only your teacher sees this", systemImage: "lock.fill").font(.footnote.weight(.semibold)).foregroundStyle(Color(hex: 0x7A5900))
      }
      let star = Text(question.isRequired ? " *" : "").foregroundStyle(Color.missing)
      Text("\(prompt)\(question.options?.optional == true ? " (Optional)" : "")\(star)").font(question.isSection ? .title3.bold() : .headline)
      if !question.subtitle.isEmpty { Text(question.subtitle).font(.subheadline).foregroundStyle(Color.ink2) }
      if question.kind == "ranking" {
        Text("Touch and hold one, then drag it up or down.").font(.subheadline).foregroundStyle(Color.ink2)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      [question.isPrivate ? "Only your teacher sees this." : "", prompt, question.isRequired ? "(required)" : "", question.subtitle]
        .filter { !$0.isEmpty }.joined(separator: " "))
    .accessibilityAddTraits(.isHeader)
  }

  // MARK: Words

  private func box(_ name: String, _ text: Binding<String>, oneLine: Bool = false) -> some View {
    TextField("", text: text, axis: oneLine ? .horizontal : .vertical)
      .lineLimit(oneLine ? 1...1 : 3...12)
      .focused(typing)
      .modifier(Field())
      .accessibilityLabel(name)
  }

  private var text: Binding<String> {
    Binding { if case .text(let text) = answering.answer(question) { text } else { "" } } set: { answering.set(.text($0), for: question) }
  }

  @ViewBuilder private var textBox: some View {
    box(prompt, text, oneLine: question.options?.long == false)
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

  private var boxes: some View {
    ForEach(Array(question.boxes.enumerated()), id: \.offset) { at, label in
      VStack(alignment: .leading, spacing: 4) {
        if !label.isEmpty { Text(label).font(.subheadline).accessibilityHidden(true) }
        box(label.isEmpty ? prompt : label, Binding { said[at] } set: { new in
          var all = said
          all[at] = new
          answering.set(.boxes(all), for: question)
        }, oneLine: true)
      }
    }
  }
  private var said: [String] {
    var all: [String] = if case .boxes(let all) = answering.answer(question) { all } else { [] }
    while all.count < question.boxes.count { all.append("") }
    return all
  }

  // MARK: One of a list, or some of it

  private func row(_ title: String, isOn: Bool, one: Bool, _ press: @escaping () -> Void) -> some View {
    Button(action: press) {
      HStack(spacing: 12) {
        Image(systemName: one ? (isOn ? "largecircle.fill.circle" : "circle") : (isOn ? "checkmark.square.fill" : "square"))
          .font(.title3).foregroundStyle(isOn ? Color.action : Color.quietMark).contentTransition(.symbolEffect(.replace))
        Text(title).foregroundStyle(Color.ink).multilineTextAlignment(.leading)
        Spacer(minLength: 0)
      }
      .frame(minHeight: 32)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .sensoryFeedback(.selection, trigger: isOn)
  }

  private func picks(_ list: [(value: String, name: String)]) -> some View {
    ForEach(list, id: \.value) { value, name in
      row(name, isOn: text.wrappedValue == value, one: true) { answering.set(text.wrappedValue == value ? nil : .text(value), for: question) }
    }
  }

  private var cores: some View {
    let allowed = question.cores == [""] ? Core.order : question.cores
    let groups = ["Communication", "Thinking", "Personal & Social"].map { group in Core.all.filter { $0.group == group && allowed.contains($0.id) } }
    return ForEach(groups.filter { !$0.isEmpty }, id: \.first!.group) { group in
      Text(group[0].group).font(.footnote.weight(.semibold)).foregroundStyle(Color.ink2)
      picks(group.map { ($0.id, $0.name) })
    }
  }

  private var picked: (choices: [String], other: String?) {
    if case .choice(let picked, let other) = answering.answer(question) { (picked, other) } else { ([], nil) }
  }
  private func pick(_ choice: String) {
    var (choices, other) = picked
    let isOn = choices.contains(choice)
    if question.takesOne { (choices, other) = (isOn ? [] : [choice], nil) } else if isOn { choices.removeAll { $0 == choice } } else { choices.append(choice) }
    answering.set(.choice(choices, other: other), for: question)
  }
  private func pickOther(_ on: Bool) { answering.set(.choice(question.takesOne && on ? [] : picked.choices, other: on ? "" : nil), for: question) }

  @ViewBuilder private var choices: some View {
    let list = answering.choices(question)
    let hasOther = question.options?.other == true
    if question.options?.dropdown == true {
      // "" is nothing chosen, and no choice is empty; Other is a choice of its own kind.
      Picker("Your Answer", selection: Binding<String?> { picked.other != nil ? nil : picked.choices.first ?? "" } set: { new in
        if let new { answering.set(new.isEmpty ? nil : .choice([new], other: nil), for: question) } else { pickOther(true) }
      }) {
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
    if hasOther, let other = picked.other {
      box("Your other answer", Binding { other } set: { answering.set(.choice(picked.choices, other: $0), for: question) }, oneLine: true)
    }
  }

  // MARK: Scales

  private func tile(_ title: String, isOn: Bool, look: LevelLook? = nil, says: String? = nil, _ press: @escaping () -> Void) -> some View {
    Button(action: press) {
      Text(title).font(.subheadline.weight(.semibold)).multilineTextAlignment(.center)
        .foregroundStyle(isOn ? look?.text ?? .white : Color.ink)
        .padding(.horizontal, 6)
        .frame(maxWidth: .infinity, minHeight: 44, maxHeight: .infinity)
        .background(isOn ? look?.tint ?? .action : Color.page, in: .rect(cornerRadius: 12))
        .overlay { RoundedRectangle(cornerRadius: 12).stroke(isOn ? look?.line ?? .action : .hairline, lineWidth: isOn ? 2 : 1) }
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(says ?? title)
    .accessibilityAddTraits(isOn ? .isSelected : [])
    .sensoryFeedback(.selection, trigger: isOn)
  }

  private var rating: some View {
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

  private var likert: some View {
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

  private var scales: some View {
    let (levels, why): ([String: Int], [String: String]) =
      if case .scale(let levels, let why) = answering.answer(question) { (levels, why) } else { ([:], [:]) }
    return ForEach(question.cores, id: \.self) { id in
      VStack(alignment: .leading, spacing: 8) {
        if let core = Core.named(id) {
          Text(core.name).fontWeight(.semibold).accessibilityAddTraits(.isHeader)
          Text(core.line).font(.subheadline).foregroundStyle(Color.ink2)
        }
        Columns(spacing: 6) {
          ForEach(Array(question.steps.enumerated()), id: \.offset) { at, step in
            tile(step, isOn: levels[id] == at + 1, look: LevelLook(at + 1)) {
              var levels = levels
              levels[id] = levels[id] == at + 1 ? nil : at + 1
              answering.set(.scale(levels, why: why), for: question)
            }
          }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Core.named(id)?.name ?? prompt)
        Text("Why? One sentence.").font(.subheadline).accessibilityHidden(true)
        box("Why? One sentence.", Binding { why[id] ?? "" } set: { new in
          var why = why
          why[id] = new
          answering.set(.scale(levels, why: why), for: question)
        })
      }
      .padding(.vertical, 4)
    }
  }

  // MARK: A day, and an order

  @ViewBuilder private var date: some View {
    if let day = Day(text.wrappedValue) {
      HStack {
        DatePicker("Your Day", selection: Binding { day.date } set: { text.wrappedValue = Day($0).iso }, displayedComponents: .date)
          .labelsHidden()
        Spacer()
        Button("Clear") { answering.set(nil, for: question) }.buttonStyle(.borderless)
      }
    } else {
      Button("Pick a Day", systemImage: "calendar") { text.wrappedValue = Day.today.iso }.buttonStyle(.bordered)
    }
  }

  private var ranking: some View {
    let order: [String] = if case .ranking(let order) = answering.answer(question) { question.ranked(order) } else { question.choices }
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
