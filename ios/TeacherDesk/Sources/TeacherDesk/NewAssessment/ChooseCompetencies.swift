import SwiftUI
import TeacherKit

private typealias Labels = Rules.NewAssessmentLabels

/// Ticks the class's competencies in a window, as a list or as codes. Done keeps the ticks; Cancel and Escape leave them as
/// they were (web/ChooseCompetencies.tsx).
struct ChooseCompetencies: View {
  private struct Asked: Equatable {
    let version: Int
    let search: String
    let chosen: [Door.CompetencyId]
  }

  let model: NewAssessmentModel
  @State var chosen: [Door.CompetencyId]
  @Environment(Desk.self) private var desk
  @Environment(\.shutsBox) private var dismiss
  @State private var search = ""
  @State private var shown: Rules.FormChoosing?
  @State private var pointed: Rules.ChoosingOne?
  @FocusState private var isSearching: Bool

  var body: some View {
    VStack(spacing: 0) {
      head
        .padding(EdgeInsets(top: Look.space4, leading: Look.space6, bottom: Look.space2, trailing: Look.space6))
      Look.dividerMedium.frame(height: 1)
      ScrollView {
        LazyVStack(alignment: .leading, spacing: Look.space5) {
          ForEach(shown?.folders ?? [], id: \.key) { folder($0) }
          if shown?.folders.isEmpty == true {
            Text(Labels.noMatch).foregroundStyle(Look.text2).padding(.leading, Look.space1)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, Look.space5)
        .padding(.vertical, Look.space4)
      }
      .frame(height: shown?.view == .codes ? 340 : 480)
      Look.dividerMedium.frame(height: 1)
      if shown?.view == .codes { whole }
      HStack(spacing: Look.space2) {
        Spacer()
        // Escape clears the search first.
        Button(Shared.cancel, role: .cancel) { if search.isEmpty { dismiss() } else { search = "" } }
          .keyboardShortcut(.cancelAction)
        Button(Labels.done) {
          model.did(.competencies, chosen.map(\.rawValue).joined(separator: ","))
          dismiss()
        }
        .buttonStyle(.main)
        .keyboardShortcut(.return)
      }
      .padding(EdgeInsets(top: Look.space2, leading: Look.space6, bottom: Look.space5, trailing: Look.space6))
    }
    .font(.system(size: Look.textBase))
    .frame(width: 720)
    .onAppear { isSearching = true }
    .task(id: Asked(version: desk.version, search: search, chosen: chosen)) {
      let now = try? await desk.door.rules.readFormChoosing(search, ticked: chosen)
      if !Task.isCancelled, let now { shown = now }
    }
  }

  private var head: some View {
    HStack(spacing: Look.space3) {
      Text(Labels.chooseCompetencies).font(.system(size: Look.textXl, weight: .semibold))
        .accessibilityAddTraits(.isHeader)
      Text(shown?.count ?? "").font(.system(size: Look.textSm)).monospacedDigit().foregroundStyle(Look.text2)
      Segments(
        Labels.choosingView,
        selection: Binding {
          shown?.view ?? .list
        } set: { view in
          Task { try? await desk.door.setChoosingView(view) }
        }
      ) {
        Text(Labels.asList).tag(Door.ChoosingView.list)
        Text(Labels.asCodes).tag(Door.ChoosingView.codes)
      }
      .labelsHidden().fixedSize()
      TextField(Labels.findCompetency, text: $search, prompt: Text(Labels.findExample))
        .textFieldStyle(.search)
        .labelsHidden()
        .frame(width: 240)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .focused($isSearching)
        // Return ticks the first one found.
        .onSubmit { if !search.isEmpty, let first = shown?.folders.first?.ones.first { toggle(first.id) } }
    }
  }

  private func toggle(_ id: Door.CompetencyId) { has(id).wrappedValue.toggle() }

  private func has(_ id: Door.CompetencyId) -> Binding<Bool> {
    Binding {
      chosen.contains(id)
    } set: { isOn in
      chosen.removeAll { $0 == id }
      if isOn { chosen.append(id) }
    }
  }

  /// A folder's own tick is for those of it on screen: a search never ticks one it hides.
  private func folder(_ folder: Rules.ChoosingGroup) -> some View {
    VStack(alignment: .leading, spacing: 0) {
      if !folder.course.isEmpty {
        Text(folder.course).font(.system(size: Look.textMd, weight: .semibold)).padding(.bottom, Look.space2)
      }
      Toggle(sources: folder.ones.map { has($0.id) }, isOn: \.self) { Text(folder.name).fontWeight(.semibold) }
        .help(folder.tip)
        .padding(.leading, Look.space2 + 3)
        .padding(.bottom, Look.space1)
      if shown?.view == .codes {
        Wrapping(across: Look.space2, down: Look.space2) {
          ForEach(folder.ones) { one in
            CodeChip(one: one, isOn: chosen.contains(one.id)) { toggle(one.id) }
              .onHover { if $0 { pointed = one } }
          }
        }
        .padding(.top, Look.space1)
      } else {
        ForEach(folder.ones) { one in
          ChoosingLine(one: one, isOn: has(one.id)) { statements(one) }
        }
      }
    }
    .toggleStyle(.houseTick)
  }

  private func statements(_ one: Rules.ChoosingOne) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      ForEach(one.statements, id: \.self) { Text("• \($0)").fixedSize(horizontal: false, vertical: true) }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// The whole of the one pointed at.
  private var whole: some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      if let one = pointed {
        HStack(spacing: Look.space3) {
          Text("\(one.code) \(one.name)").bold()
          Text(one.used)
        }
        .foregroundStyle(Look.text)
        Text(one.wording.isEmpty ? one.name : one.wording)
        if !one.statements.isEmpty { Text(Labels.iCan).bold() }
        statements(one)
      } else {
        Text(Labels.pointAt)
      }
    }
    .font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
    .padding(.horizontal, Look.space6)
    .padding(.top, Look.space2)
    .frame(maxWidth: .infinity, minHeight: 150, maxHeight: 150, alignment: .topLeading)
    .clipped()
  }
}

/// A competency to tick, with its whole wording and its I Can statements.
private struct ChoosingLine<Statements: View>: View {
  let one: Rules.ChoosingOne
  @Binding var isOn: Bool
  @ViewBuilder let statements: Statements
  @State private var isOver = false

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Toggle(isOn: $isOn) {
        HStack(alignment: .firstTextBaseline, spacing: Look.space2) {
          Text(one.code).fontWeight(.semibold).frame(minWidth: 44, alignment: .leading)
          VStack(alignment: .leading, spacing: 0) {
            Text(one.name)
            if !one.wording.isEmpty, one.wording != one.name {
              Text(one.wording).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            }
          }
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .contentShape(.rect)
      }
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 6)
      if !one.statements.isEmpty {
        DisclosureGroup {
          statements
        } label: {
          Text(Labels.iCan).foregroundStyle(Look.link)
        }
        .disclosureGroupStyle(BlueTriangle())
        .font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
        .padding(EdgeInsets(top: 0, leading: 84, bottom: Look.space2, trailing: Look.space2))
      }
    }
    .background(isOver ? Look.overlayHover : .clear)
    .padding(.leading, 3)
    .overlay(alignment: .leading) {
      Rectangle().fill(Look.given(one.colour).map { Color(nsColor: $0) } ?? Look.border).frame(width: 3)
    }
    .onHover { isOver = $0 }
  }
}

/// A competency as a chip to press (web/Codes.module.css).
private struct CodeChip: View {
  let one: Rules.ChoosingOne
  let isOn: Bool
  let press: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Look.radiusSm)
    Button(action: press) {
      Text("\(Text(one.code).bold()) \(one.name)").font(.system(size: Look.textBase))
        .padding(.horizontal, Look.space3)
        .padding(.vertical, Look.space1)
        .background(isOn ? Look.activeLight : Look.surface, in: shape)
        .overlay { shape.strokeBorder(isOn ? Look.active : Look.border) }
        .contentShape(.rect)
    }
    .buttonStyle(.bare)
    .accessibilityAddTraits(isOn ? .isSelected : [])
  }
}

/// A small blue triangle before its name, which turns down as it opens (the web's `summary`).
private struct BlueTriangle: DisclosureGroupStyle {
  func makeBody(configuration: Configuration) -> some View {
    VStack(alignment: .leading, spacing: Look.space1) {
      Button {
        configuration.isExpanded.toggle()
      } label: {
        HStack(spacing: 6) {
          Image(systemName: "arrowtriangle.right.fill").font(.system(size: 8))
            .rotationEffect(.degrees(configuration.isExpanded ? 90 : 0))
          configuration.label
        }
        .foregroundStyle(Look.link)
      }
      .buttonStyle(.bare)
      .accessibilityValue(configuration.isExpanded ? "expanded" : "collapsed")
      if configuration.isExpanded { configuration.content }
    }
  }
}
