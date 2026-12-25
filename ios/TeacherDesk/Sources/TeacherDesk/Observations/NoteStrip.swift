import SwiftUI
import TeacherKit

private typealias Labels = Rules.ObservationsLabels

/// Where a note is written: whom it is about and what type it is, its words, and what goes with them (web/NoteStrip.tsx).
/// It is the box at the top of Observations, the inside of Add Observation, and any page's own box.
struct NoteStrip: View {
  let note: Observing
  /// What the empty box says.
  var hint = Labels.whatNoticed
  /// Escape, with nothing offered. A box that is part of a page has nothing to close.
  var close: () -> Void = {}
  @Environment(Desk.self) private var desk
  @State private var text = NoteText()
  /// The starter being made from the note.
  @State private var starter: Rules.NewStarter?

  private static let fieldHeight: CGFloat = 72

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space2) {
      NoteWho(note: note)
      // What the shorthand offers lies over what is under it.
      field.zIndex(1)
      NoteDetails(note: note, text: text) { Task { starter = await note.newStarter() } }
      NoteAfter(note: note)
    }
    .task(id: desk.version) { await note.read() }
    .onAppear { desk.writing = note }
    .onDisappear { if desk.writing === note { desk.writing = nil } }
    .onChange(of: note.turns) { text.window?.makeFirstResponder(text) }
    .spoken(note.problem)
    .spoken(note.toFlag.isEmpty ? nil : Labels.concernAdded)
    .box(isPresented: Bindable(note).isEditingStarters) {
      if let classId = desk.classId { StartersSheet(classId: classId) }
    }
    .box(isPresented: isMaking) {
      VStack(alignment: .leading, spacing: Look.space3) {
        Text(Labels.saveAsStarter).font(.system(size: Look.textLg, weight: .semibold)).accessibilityAddTraits(.isHeader)
        Text("\(Labels.leaveOutNames) \(Labels.savesStarter)").foregroundStyle(Look.text2)
          .fixedSize(horizontal: false, vertical: true)
        TextField(
          Labels.starter,
          text: Binding {
            starter?.text ?? ""
          } set: {
            starter?.text = $0
          })
        HStack(spacing: Look.space2) {
          Spacer(minLength: 0)
          Button(Shared.cancel) { starter = nil }.keyboardShortcut(.cancelAction)
          Button(Labels.saveStarter) {
            if let starter { note.keep(starter) }
            starter = nil
          }
          .keyboardShortcut(.defaultAction)
        }
        .padding(.top, Look.space2)
      }
      .padding(.vertical, Look.space6)
      .padding(.horizontal, 28)
      .frame(width: 380)
    }
  }

  private var isMaking: Binding<Bool> {
    Binding {
      starter != nil
    } set: {
      if !$0 { starter = nil }
    }
  }

  private var field: some View {
    text.takesKeyboard = !note.staysOpen
    return NoteField(note: note, text: text, close: close)
      .frame(height: Self.fieldHeight)
      .modifier(WordsEdge(isEmpty: note.draft.text.isEmpty, asks: hint, isWrong: note.isBlank))
      .overlay(alignment: .topLeading) {
        if let offers = note.offers { OffersShown(offers: offers, note: note).offset(y: Self.fieldHeight + 4) }
      }
  }
}

/// Whom it is about, and what type it is.
private struct NoteWho: View {
  let note: Observing

  private var chosen: [Door.StudentId] { note.draft.studentIds }

  var body: some View {
    let canChange = note.draft.about.canChange
    Wrapping(across: 6, down: 6) {
      RowName(Labels.student)
      ForEach(note.shown.everyone.filter { chosen.contains($0.id) }) { student in
        PickedChip(name: student.name, student: student, remove: canChange ? { toggle(student.id) } : nil)
      }
      if canChange {
        AddChip(name: Labels.student, spoken: chosen.isEmpty ? Labels.selectStudents : "Add a student") {
          note.isPicking = true
        }
        .popover(isPresented: Bindable(note).isPicking, arrowEdge: .bottom) { students }
        Text("or type @name").font(.system(size: Look.textXs)).foregroundStyle(Look.text3).frame(height: 26)
      }
      Parting()
      TypeChips(types: note.shown.types, chosen: note.draft.note.type) { type in note.change { $0.note.type = type } }
    }
  }

  /// The class, with the ones it is about ticked. It stays open for several.
  private var students: some View {
    let lines = note.shown.everyone.map {
      PickLine(id: $0.id.rawValue, name: $0.name, isChosen: chosen.contains($0.id))
    }
    return PickList(search: "Search students…", groups: [PickGroup(name: "", lines: lines)]) {
      toggle(Door.StudentId(rawValue: $0.id))
    }
  }

  private func toggle(_ id: Door.StudentId) { note.change { $0.studentIds.toggle(id) } }
}

/// Why it wasn't added or, after a concern, whether to flag each student.
private struct NoteAfter: View {
  let note: Observing

  var body: some View {
    if !note.problem.isEmpty {
      Text(note.problem).font(.system(size: Look.textSm)).foregroundStyle(Look.danger)
    } else if !note.toFlag.isEmpty {
      Wrapping(across: Look.space2, down: Look.space2) {
        Text(Labels.concernAdded).padding(.vertical, 3)
        ForEach(note.toFlag) { student in
          Button("\(Labels.flag) \(student.shortName)", systemImage: "flag") { note.flag(student) }
        }
        Button(Labels.notNow) { note.flagNobody() }
      }
      .font(.system(size: Look.textSm))
    }
  }
}

/// What a row of chips is for.
struct RowName: View {
  let name: String
  init(_ name: String) { self.name = name }

  var body: some View {
    Text(name).font(.system(size: Look.textSm, weight: .semibold)).foregroundStyle(Look.text)
      .padding(.trailing, 2).frame(height: 26)
  }
}

/// The four types, one at most. A press on the one that is on lets it go (web/TypeChips.tsx).
struct TypeChips: View {
  let types: [Rules.TypeNamed]
  let chosen: Rules.ObservationType?
  let choose: (Rules.ObservationType?) -> Void

  var body: some View {
    HStack(spacing: 6) {
      ForEach(types) { type in
        Toggle(
          type.name,
          isOn: Binding {
            chosen == type.id
          } set: {
            choose($0 ? type.id : nil)
          }
        )
        .toggleStyle(TypeLook(type: type.id))
      }
    }
    .fixedSize()
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.type)
  }
}

/// Dashed until it is chosen, then in its own colour (web/TypeChips.module.css).
private struct TypeLook: ToggleStyle {
  let type: Rules.ObservationType

  func makeBody(configuration: Configuration) -> some View {
    TypeFace(type: type, configuration: configuration)
      .accessibilityRepresentation { Toggle(isOn: configuration.$isOn) { configuration.label }.toggleStyle(.button) }
  }
}

private struct TypeFace: View {
  let type: Rules.ObservationType
  let configuration: ToggleStyleConfiguration
  @State private var isOver = false

  var body: some View {
    let isOn = configuration.isOn
    let shape = RoundedRectangle(cornerRadius: Look.radiusXs)
    Button {
      configuration.isOn.toggle()
    } label: {
      // Holds the room its bold needs, so choosing one moves nothing beside it.
      ZStack {
        configuration.label.fontWeight(.semibold).hidden().accessibilityHidden(true)
        configuration.label.fontWeight(isOn ? .semibold : .regular)
      }
      .font(.system(size: Look.textSm))
      .foregroundStyle(isOn ? ink : Look.text2)
      .padding(.horizontal, 9)
      .frame(height: 26)
      .background(isOn ? fill : isOver ? Look.overlayHover : .clear, in: shape)
      .background(Look.surface, in: shape)
      .overlay {
        if !isOn { shape.strokeBorder(Look.border, style: StrokeStyle(lineWidth: 1, dash: [3])) }
      }
      .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .onHover { isOver = $0 }
  }

  private var ink: Color {
    switch type {
    case .strength: Look.score3
    case .growth: Look.link
    case .concern: Look.score2
    case .note: Look.obsNoteText
    }
  }

  private var fill: Color {
    switch type {
    case .strength: Look.score3.opacity(0.14)
    case .growth: Look.active.opacity(0.14)
    case .concern: Look.score2.opacity(0.16)
    case .note: Look.obsNote.opacity(0.24)
    }
  }
}

/// What the shorthand could be, under the note.
private struct OffersShown: View {
  let offers: Rules.Offers
  let note: Observing

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach([offers.heading, offers.note].filter { !$0.isEmpty }, id: \.self) { words in
        Text(words).font(.system(size: Look.textXs)).foregroundStyle(Look.text2)
          .padding(.horizontal, Look.space2).padding(.vertical, 3)
      }
      ForEach(Array(offers.lines.enumerated()), id: \.element.id) { index, line in
        let isLit = index == note.lit
        Button {
          note.pick(line)
        } label: {
          HStack(spacing: Look.space2) {
            if let colour = Look.given(line.colour) {
              Circle().fill(Color(nsColor: colour)).frame(width: 8, height: 8)
            }
            Text(line.name).lineLimit(1)
            Spacer(minLength: 0)
            Text(line.sets).font(.system(size: Look.textXs)).opacity(0.8).lineLimit(1)
          }
          .padding(.horizontal, Look.space2)
          .frame(height: 22)
          .foregroundStyle(isLit ? Look.onFill : Look.text)
          .background(isLit ? Look.activeFill : .clear, in: .rect(cornerRadius: 5))
          .contentShape(.rect)
        }
        .buttonStyle(.bare)
        .accessibilityAddTraits(isLit ? .isSelected : [])
      }
    }
    .padding(5)
    .frame(width: 380)
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.suggestions)
    // The keyboard stays in the note, so VoiceOver is told the line it is on.
    .spoken(note.lit.map { offers.lines[$0].name })
  }
}

extension Array where Element: Equatable {
  /// Takes it off, or puts it at the end.
  mutating func toggle(_ one: Element) {
    if let at = firstIndex(of: one) { remove(at: at) } else { append(one) }
  }
}
