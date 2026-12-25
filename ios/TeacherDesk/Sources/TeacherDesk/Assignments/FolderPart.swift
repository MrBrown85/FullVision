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
  @Environment(\.colorScheme) private var scheme

  private var colour: Color? { Look.given(folder.colour).map { Color(nsColor: $0) } }
  private var isMovable: Bool { !folder.isUngrouped && model.shown?.isNarrowed == false }
  private var landing: Landing.How? { model.landing.flatMap { $0.on == .folder(folder.key) ? $0.how : nil } }

  var body: some View {
    VStack(alignment: .leading, spacing: Look.space3) {
      heading
      if folder.isOpen {
        ForEach(folder.cards, id: \.key, content: card)
        if !folder.hint.isEmpty {
          Text(folder.hint).font(.system(size: Look.textBase))
            .multilineTextAlignment(.center)
            .frame(maxWidth: .infinity)
            .padding(Look.space6)
            .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Look.dividerHeavy, style: Look.draftLine) }
        }
      }
    }
    .padding(.top, colour == nil ? Look.space2 : Look.space3)
    .padding([.horizontal, .bottom], colour == nil ? 0 : Look.space3)
    .background {
      if let colour {
        RoundedRectangle(cornerRadius: Look.radiusXl).fill(colour.opacity(scheme == .dark ? 0.16 : 0.07)).strokeBorder(
          Look.dividerMedium)
      }
    }
    .overlay {
      if landing == .into { RoundedRectangle(cornerRadius: Look.radiusXl).strokeBorder(Look.active, lineWidth: 2) }
    }
    .modifier(LandingLine(how: landing))
    .opacity(isMoved ? 0.35 : colour == nil && folder.cards.isEmpty && landing == nil ? 0.55 : 1)
    .onDrop(of: [MovedWork.type], delegate: FolderDrop(folder: folder, model: model))
  }

  private var isMoved: Bool {
    if model.landing != nil, case .module(let id) = model.moved { id.rawValue == folder.key } else { false }
  }

  private var heading: some View {
    HStack(spacing: Look.space2) {
      if isMovable { Grip(moved: .module(Door.ModuleId(rawValue: folder.key)), model: model) }
      Chevron(isOpen: folder.isOpen).padding(.horizontal, Look.space2)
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
    .frame(minHeight: 32)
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
    Menu {
      if isMovable, place > 0 { Button(Labels.moveUp) { move(-1) } }
      if isMovable, place < count - 1 { Button(Labels.moveDown) { move(1) } }
      Button(Labels.deleteModule, systemImage: "trash", role: .destructive) {
        model.delete(Door.ModuleId(rawValue: folder.key))
      }
    } label: {
      Image(systemName: "ellipsis")
    }
    .menuStyle(.button)
    .buttonStyle(.borderless)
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
  @State private var isOver = false
  @FocusState private var isIn: Bool

  private var id: Door.ModuleId { Door.ModuleId(rawValue: folder.key) }

  var body: some View {
    TextField(Labels.moduleName, text: $typed)
      .textFieldStyle(.plain)
      .font(.system(size: Look.textMd, weight: .bold))
      .fixedSize()
      .padding(.horizontal, Look.space2)
      .padding(.vertical, 2)
      .background {
        let shape = RoundedRectangle(cornerRadius: 6)
        if isIn {
          shape.fill(Look.surface).strokeBorder(Look.active)
          shape.inset(by: -1.5).stroke(Look.active.opacity(0.15), lineWidth: 3)
        } else if isOver {
          shape.fill(Look.overlayHover)
        }
      }
      .onHover { isOver = $0 }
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
    .buttonStyle(.plain)
    .help(Labels.changeColour)
    .accessibilityLabel(Labels.changeColour)
    .popover(isPresented: $isOpen, arrowEdge: .bottom) {
      VStack(alignment: .leading, spacing: Look.space3) {
        offered
        custom
      }
      .padding(Look.space3)
    }
  }

  /// Under the ten, any other.
  private var custom: some View {
    Button {
      isOpen = false
      ColourPanel.shared.open(at: Look.given(folder.colour)) { [weak model, folder] in
        model?.colour(Door.ModuleId(rawValue: folder.key), $0)
      }
    } label: {
      HStack(spacing: Look.space2) {
        Text(Labels.customColour)
        swatch(folder.colour, 20)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .font(.system(size: Look.textSm))
    .help(Labels.pickColour)
    .accessibilityLabel(Labels.pickColour)
  }

  private var offered: some View {
    LazyVGrid(columns: Array(repeating: GridItem(.fixed(28), spacing: Look.space2), count: 5), spacing: Look.space2) {
      ForEach(Array((model.page?.colours ?? []).enumerated()), id: \.element) { at, colour in
        Button {
          isOpen = false
          model.colour(Door.ModuleId(rawValue: folder.key), colour)
        } label: {
          swatch(colour, 28, round: Look.radiusSm).overlay {
            if colour == folder.colour {
              RoundedRectangle(cornerRadius: 11).inset(by: -3).stroke(Look.text, lineWidth: 2)
            }
          }
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Colour \(at + 1)")
        .accessibilityAddTraits(colour == folder.colour ? .isSelected : [])
      }
    }
  }

  private func swatch(_ colour: String, _ size: CGFloat, round: CGFloat = 5) -> some View {
    RoundedRectangle(cornerRadius: round)
      .fill(Look.given(colour).map { Color(nsColor: $0) } ?? Look.border)
      .frame(width: size, height: size)
  }
}

/// The arrow of something that opens: it turns down as it does.
struct Chevron: View {
  let isOpen: Bool

  var body: some View {
    Image(systemName: "chevron.down")
      .imageScale(.small)
      .fontWeight(.semibold)
      .rotationEffect(.degrees(isOpen ? 0 : -90))
      .animation(.easeOut(duration: Look.durationMicro), value: isOpen)
      .accessibilityHidden(true)
  }
}
