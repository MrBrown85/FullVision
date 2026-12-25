import SwiftUI
import TeacherKit

private typealias Labels = Rules.AssignmentsLabels

/// A module's work under its name, tinted its colour. Work in no module is under a plain heading, faded with none.
struct FolderPart<Card: View>: View {
  let folder: Rules.WorkFolder
  let model: AssignmentsModel
  /// Where it is among the modules, from 0, and how many there are.
  let place: Int
  let count: Int
  let head: FoldHead
  @ViewBuilder let card: (Rules.WorkCard) -> Card

  private var colour: Color? { Look.given(folder.colour).map { Color(nsColor: $0) } }
  private var isMovable: Bool { !folder.isUngrouped && model.shown?.isNarrowed == false }
  private var landing: Landing.How? { model.landing.flatMap { $0.on == .folder(folder.key) ? $0.how : nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      heading
      if folder.isOpen {
        ForEach(folder.cards, id: \.key, content: card)
        if !folder.hint.isEmpty {
          Text(folder.hint).font(.system(size: Look.textSm)).foregroundStyle(Look.text2)
            .padding(.horizontal, Look.space1)
        }
      }
    }
    .padding(.top, colour == nil ? Look.space2 : Look.space3)
    .padding([.horizontal, .bottom], colour == nil ? 0 : Look.space3)
    .background {
      if let colour {
        RoundedRectangle(cornerRadius: Look.radiusXl).fill(colour.opacity(0.07)).strokeBorder(Look.dividerMedium)
      }
    }
    .overlay {
      if landing == .into { RoundedRectangle(cornerRadius: Look.radiusXl).strokeBorder(Look.active, lineWidth: 2) }
    }
    .modifier(LandingLine(how: landing))
    .opacity(colour == nil && folder.cards.isEmpty && landing == nil ? 0.55 : 1)
    .onDrop(of: [MovedWork.type], delegate: FolderDrop(folder: folder, model: model))
  }

  private var heading: some View {
    HStack(spacing: Look.space3) {
      if isMovable { Grip(moved: .module(Door.ModuleId(rawValue: folder.key)), model: model) }
      Chevron(isOpen: folder.isOpen)
      if folder.isUngrouped {
        name(Text(folder.name).font(.system(size: Look.textMd, weight: .bold)).accessibilityHidden(true))
      } else {
        ModuleColour(folder: folder, model: model)
        name(ModuleName(folder: folder, model: model))
      }
      if !folder.count.isEmpty {
        Text(folder.count)
          .font(.system(size: Look.textXs, weight: .semibold))
          .padding(.horizontal, Look.space2)
          .padding(.vertical, 2)
          .background(colour == nil ? Look.overlayHover : Look.surface, in: .rect(cornerRadius: Look.radius))
      }
      Spacer(minLength: 0)
      if !folder.isUngrouped { more }
    }
    .padding(.horizontal, Look.space1)
    .frame(minHeight: 30)
    .modifier(head)
  }

  private func name(_ words: some View) -> some View {
    words
      .background {
        // Unseen behind the name, not hidden: it is the heading VoiceOver reads, and where the keyboard is.
        Text(folder.name)
          .foregroundStyle(.clear)
          .lineLimit(1)
          .accessibilityLabel(folder.name)
          .accessibilityAddTraits(.isHeader)
          .accessibilityHeading(.h2)
          .overlay { head.triangle(isOpen: folder.isOpen) }
      }
  }

  private var more: some View {
    HouseMenu {
      if isMovable, place > 0 { Button(Labels.moveUp) { move(-1) } }
      if isMovable, place < count - 1 { Button(Labels.moveDown) { move(1) } }
      Button(Labels.deleteModule, systemImage: "trash", role: .destructive) {
        model.delete(Door.ModuleId(rawValue: folder.key))
      }
    } label: {
      Image(systemName: "ellipsis")
    }
    .redLines(Labels.deleteModule)
    .menuKind(.quiet)
    .menuIndicator(.hidden)
    .fixedSize()
    .accessibilityLabel("More for \(folder.name)")
  }

  private func move(_ by: Int) { model.move(Door.ModuleId(rawValue: folder.key), to: place + by) }
}

/// A module's name, to type over. It saves on Return, or when it is left. Escape, or an empty name, puts the old one back.
private struct ModuleName: View {
  let folder: Rules.WorkFolder
  let model: AssignmentsModel
  @State private var typed = ""
  @FocusState private var isIn: Bool

  private var id: Door.ModuleId { Door.ModuleId(rawValue: folder.key) }

  var body: some View {
    TextField(Labels.moduleName, text: $typed)
      .textFieldStyle(.plain)
      .font(.system(size: Look.textMd, weight: .bold))
      .fixedSize()
      .focused($isIn)
      .onSubmit { isIn = false }
      .onExitCommand {
        typed = folder.name
        isIn = false
      }
      .onChange(of: isIn) { _, now in if !now { leave() } }
      .onDisappear { leave() }
      .onChange(of: folder.name, initial: true) { typed = folder.name }
      // Just made: a box given the keyboard has its words selected.
      .onChange(of: model.made, initial: true) { if model.made == id { isIn = true } }
  }

  private func leave() {
    guard typed != folder.name else { return }
    let name = typed.trimmingCharacters(in: .whitespacesAndNewlines)
    // An empty one puts the old one back.
    if name.isEmpty || name == folder.name { return typed = folder.name }
    typed = name
    model.rename(id, to: name)
  }
}

/// Its colour opens a small set to choose from.
private struct ModuleColour: View {
  let folder: Rules.WorkFolder
  let model: AssignmentsModel
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      swatch(folder.colour, 16)
    }
    .buttonStyle(.bare)
    .help(Labels.changeColour)
    .accessibilityLabel(Labels.changeColour)
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      HStack(spacing: Look.space2) {
        ForEach(Array((model.page?.colours ?? []).enumerated()), id: \.element) { at, colour in
          Button {
            isOpen = false
            model.colour(Door.ModuleId(rawValue: folder.key), colour)
          } label: {
            swatch(colour, 22).overlay {
              if colour == folder.colour { Image(systemName: "checkmark").foregroundStyle(Look.onFill) }
            }
          }
          .buttonStyle(.bare)
          .accessibilityLabel("Colour \(at + 1)")
        }
      }
      .padding(Look.space3)
    }
  }

  private func swatch(_ colour: String, _ size: CGFloat) -> some View {
    RoundedRectangle(cornerRadius: 5)
      .fill(Look.given(colour).map { Color(nsColor: $0) } ?? Look.border)
      .frame(width: size, height: size)
  }
}

/// The arrow of something that opens: down when it is open.
struct Chevron: View {
  let isOpen: Bool

  var body: some View {
    Image(systemName: "chevron.down")
      .imageScale(.small)
      .rotationEffect(.degrees(isOpen ? 0 : -90))
      .accessibilityHidden(true)
  }
}
