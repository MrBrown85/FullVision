import SwiftUI
import TeacherKit

/// Add Observation: what the teacher noticed about a student, in a sheet over the page (web/AddObservation.tsx).
struct AddObservation: View {
  let note: Observing
  @Environment(Desk.self) private var desk
  @Environment(\.dismiss) private var dismiss
  @State private var text = NoteText()
  /// The starter being made from the note.
  @State private var starter: Rules.NewStarter?

  private typealias Labels = Rules.ObservationsLabels
  private static let fieldHeight: CGFloat = 84

  var body: some View {
    VStack(spacing: 0) {
      HStack(alignment: .firstTextBaseline, spacing: Look.space3) {
        Text(Labels.addObservation).font(.system(size: Look.textXl, weight: .bold)).accessibilityAddTraits(.isHeader)
        Text(note.about).foregroundStyle(.secondary).lineLimit(1)
        Spacer(minLength: 0)
      }
      .padding(Look.space4)
      Divider()
      VStack(alignment: .leading, spacing: Look.space3) {
        if note.draft.about.canChange { NoteStudents(note: note) }
        field.zIndex(1)
        NoteDetails(note: note)
        after
      }
      .padding(Look.space4)
      // What the shorthand offers lies over the buttons.
      .zIndex(1)
      Divider()
      foot.padding(Look.space4)
    }
    .frame(width: 540)
    .task(id: desk.version) { await note.read() }
    .onChange(of: note.isDone) { if note.isDone { dismiss() } }
    .spoken(note.problem)
    .spoken(note.toFlag.isEmpty ? nil : Labels.concernAdded)
    .sheet(isPresented: Bindable(note).isEditingStarters) {
      if let classId = desk.classId { StartersSheet(classId: classId) }
    }
    .alert(Labels.saveAsStarter, isPresented: isMaking) {
      TextField(
        Labels.starter,
        text: Binding {
          starter?.text ?? ""
        } set: {
          starter?.text = $0
        })
      Button(Labels.saveStarter) { if let starter { note.keep(starter) } }
      Button(Shared.cancel, role: .cancel) {}
    } message: {
      Text("\(Labels.leaveOutNames) \(Labels.savesStarter)")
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
    NoteField(note: note, text: text) { dismiss() }
      .frame(height: Self.fieldHeight)
      .background(alignment: .topLeading) {
        if note.draft.text.isEmpty {
          Text(Labels.whatNoticed)
            .font(.system(size: Look.textMd))
            .foregroundStyle(Look.text3)
            .padding(.horizontal, 9)
            .padding(.vertical, Look.space2)
            .accessibilityHidden(true)
        }
      }
      .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
      .overlay {
        RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(note.isBlank ? Look.danger : Look.border)
      }
      .overlay(alignment: .topLeading) {
        if let offers = note.offers { OffersShown(offers: offers, note: note).offset(y: Self.fieldHeight + 4) }
      }
  }

  /// Why it wasn't added or, after a concern, whether to flag each student.
  @ViewBuilder private var after: some View {
    if !note.problem.isEmpty {
      Text(note.problem).font(.callout).foregroundStyle(Look.danger)
    } else if !note.toFlag.isEmpty {
      Wrapping(across: Look.space2, down: Look.space2) {
        Text(Labels.concernAdded).padding(.vertical, 3)
        ForEach(note.toFlag) { student in
          Button("\(Labels.flag) \(student.shortName)", systemImage: "flag") { note.flag(student) }
        }
        Button(Labels.notNow) { note.flagNobody() }
      }
    }
  }

  private var foot: some View {
    HStack {
      Menu(Labels.starter) {
        ForEach(note.shown.starters) { starter in
          Button(starter.text) { note.put(starter.id, over: text.selectedRange()) }
        }
        Divider()
        Button(Labels.editStarters) { note.isEditingStarters = true }
      }
      .fixedSize()
      Button("\(Labels.saveAsStarter)…") { Task { starter = await note.newStarter() } }.disabled(isBlank)
      Spacer()
      Button(Labels.close, role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
      Button(Labels.add) { Task { await note.add() } }.keyboardShortcut(.defaultAction).disabled(isBlank)
    }
  }

  private var isBlank: Bool { note.draft.text.allSatisfy(\.isWhitespace) }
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
        .buttonStyle(.plain)
        .accessibilityAddTraits(isLit ? .isSelected : [])
      }
    }
    .padding(5)
    .frame(width: 380)
    .background(Look.surface, in: .rect(cornerRadius: Look.radiusSm))
    .overlay { RoundedRectangle(cornerRadius: Look.radiusSm).strokeBorder(Look.border) }
    .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Rules.ObservationsLabels.suggestions)
    // The keyboard stays in the note, so VoiceOver is told the line it is on.
    .spoken(note.lit.map { offers.lines[$0].name })
  }
}
