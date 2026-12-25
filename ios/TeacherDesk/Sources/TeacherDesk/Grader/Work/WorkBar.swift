import SwiftUI
import TeacherKit

private typealias Labels = Rules.GraderLabels

/// The tool bar over the work: which try, how it fits, the zoom and Rotate, then what can be done on it, and Mark Up's
/// tools under it (features/grader/web/pane/WorkBar.tsx and MarkTray.tsx). Short of room it drops its words, then takes
/// two rows.
struct WorkBar: View {
  let side: Rules.GraderWorkSide
  let grader: Grader
  @State private var said = ""
  @Environment(\.accessibilityReduceMotion) private var isStill

  private var look: WorkLook { grader.work.look }

  var body: some View {
    VStack(spacing: Look.space1) {
      ViewThatFits(in: .horizontal) {
        bar(hasWords: true)
        bar(hasWords: false)
        VStack(spacing: Look.space1) {
          HStack(spacing: Look.space2) {
            versions; markers(hasWords: false)
          }
          HStack(spacing: Look.space2) { sizes(hasWords: false) }
        }
        .modifier(OnBar())
      }
      if look.isDown, let shown = side.markUp {
        MarkTray(look: look, shown: shown).transition(.move(edge: .top).combined(with: .opacity)).zIndex(-1)
      }
    }
    .animation(isStill ? nil : Look.easeOut(0.18), value: look.isDown)
    .padding(.top, Look.space3)
    .padding(.horizontal, Look.space3)
  }

  private func bar(hasWords: Bool) -> some View {
    HStack(spacing: Look.space2) {
      versions
      sizes(hasWords: hasWords)
      markers(hasWords: hasWords)
    }
    .modifier(OnBar())
  }

  /// New and First, while a second try is in.
  @ViewBuilder private var versions: some View {
    if !side.versions.isEmpty {
      Picker(
        Labels.version,
        selection: Binding {
          side.isFirst
        } set: {
          grader.showWork(isFirst: $0)
        }
      ) {
        ForEach(side.versions, id: \.isFirst) { Text($0.name).tag($0.isFirst) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
    }
  }

  @ViewBuilder private func sizes(hasWords: Bool) -> some View {
    if let laid = look.laid {
      Picker(
        Labels.fit,
        selection: Binding {
          laid.fit
        } set: {
          look.choose($0.rawValue)
        }
      ) {
        ForEach(laid.fits, id: \.fit) { each in
          Group {
            if hasWords { Text(each.name) } else { Image(systemName: each.fit.icon).accessibilityLabel(each.name) }
          }
          .tag(each.fit)
          .help(each.name)
        }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
      .fixedSize()
      ControlGroup {
        Button(Labels.zoomOut, systemImage: "minus") { look.zoom(isIn: false) }
          .disabled(!laid.canZoomOut).help(Labels.zoomOut)
        Menu("\(Int(laid.zoom))%") {
          ForEach(laid.choices, id: \.id) { choice in
            if choice.id == laid.choices.first(where: { $0.id.first?.isNumber == true })?.id { Divider() }
            Toggle(
              choice.name,
              isOn: Binding {
                choice.isOn
              } set: { _ in
                look.choose(choice.id)
              })
          }
        }
        .accessibilityLabel(laid.spoken)
        Button(Labels.zoomIn, systemImage: "plus") { look.zoom(isIn: true) }
          .disabled(!laid.canZoomIn).help(Labels.zoomIn)
      }
      .labelStyle(.iconOnly)
      .fixedSize()
      if laid.fit != .all, !side.pages.isEmpty {
        Button(Labels.rotate, systemImage: "rotate.right") { look.rotate() }
          .labelStyle(.iconOnly).help(Labels.rotate)
      }
    }
  }

  /// Comment, for writing, and Mark Up, for pages.
  @ViewBuilder private func markers(hasWords: Bool) -> some View {
    if side.takesPins { marker(Labels.comment, "text.bubble", look.isPicking, hasWords, comment) }
    if side.markUp != nil { marker(Labels.markUp, "pencil.tip", look.isDown, hasWords, look.toggleTools) }
  }

  private func marker(
    _ name: String, _ icon: String, _ isOn: Bool, _ hasWords: Bool, _ press: @escaping () -> Void
  ) -> some View {
    Toggle(
      isOn: Binding {
        isOn
      } set: { _ in
        press()
      }
    ) {
      if hasWords { Label(name, systemImage: icon) } else { Image(systemName: icon) }
    }
    .toggleStyle(.button)
    .tint(Look.active)
    .help(name)
    .accessibilityLabel(name)
  }

  /// With words selected it is for them, and with none, the next press on a sentence pins to it.
  private func comment() {
    // The cards have no room in Side by Side.
    if look.laid?.fit == .all { look.openWide(zoom: 100) }
    if !look.selecting.values.contains(where: { $0() }) { look.isPicking.toggle() }
  }
}

private struct OnBar: ViewModifier {
  func body(content: Content) -> some View {
    content
      .padding(Look.space1)
      .onSurface(Look.radius, Look.shadowMd, edge: Look.dividerStrong, fill: Look.surface.opacity(0.94))
  }
}

extension Door.WorkFit {
  fileprivate var icon: String {
    switch self {
    case .width: "arrow.left.and.right"
    case .page: "doc"
    case .all: "rectangle.split.2x1"
    }
  }
}

/// Mark Up's tools: what is in hand, its colour, Undo and Redo, and who sees the marks.
private struct MarkTray: View {
  let look: WorkLook
  let shown: Rules.MarkUpShown

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(spacing: Look.space2) {
        tools(hasWords: true); inks; steps; sees
      }
      HStack(spacing: Look.space2) {
        tools(hasWords: false); inks; steps; sees
      }
      HStack(spacing: Look.space2) {
        tools(hasWords: false); inks; steps
      }
      VStack(spacing: Look.space1) {
        tools(hasWords: false)
        HStack(spacing: Look.space2) {
          inks; steps
        }
      }
    }
    .modifier(OnBar())
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.markUp)
    if let said = look.marks?.said, !said.isEmpty {
      Text(said)
        .font(.system(size: Look.textSm))
        .foregroundStyle(Look.noticeText)
        .padding(Look.space2)
        .background(Look.noticeBg, in: .rect(cornerRadius: Look.radiusSm))
        .spoken(said)
    }
  }

  private func tools(hasWords: Bool) -> some View {
    Picker(
      Labels.markTool,
      selection: Binding {
        look.tool
      } set: {
        look.pick($0)
      }
    ) {
      ForEach(look.marks?.tools ?? [], id: \.tool) { each in
        Group {
          if hasWords { Text(each.name) } else { Image(systemName: each.tool.icon).accessibilityLabel(each.name) }
        }
        .tag(each.tool)
        .help(each.name)
      }
    }
    .pickerStyle(.segmented)
    .labelsHidden()
    .fixedSize()
  }

  private var inks: some View {
    HStack(spacing: 2) {
      ForEach(look.marks?.inks ?? [], id: \.ink) { each in
        Button {
          look.pick(each.ink)
        } label: {
          Circle().fill(Look.colour(each.colour)).frame(width: 18, height: 18)
            .padding(4)
            .overlay { if look.ink == each.ink { Circle().strokeBorder(Look.text, lineWidth: 2) } }
            .contentShape(.circle)
        }
        .buttonStyle(.plain)
        .help(each.name)
        .accessibilityLabel(each.name)
        .accessibilityAddTraits(look.ink == each.ink ? .isSelected : [])
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Labels.colour)
  }

  private var steps: some View {
    ControlGroup {
      Button(Labels.undo, systemImage: "arrow.uturn.backward") { look.step(isRedo: false) }
        .disabled(look.marks?.canUndo != true).help(Labels.undo)
      Button(Labels.redo, systemImage: "arrow.uturn.forward") { look.step(isRedo: true) }
        .disabled(look.marks?.canRedo != true).help(Labels.redo)
    }
    .labelStyle(.iconOnly)
    .fixedSize()
  }

  private var sees: some View {
    Text(shown.chip).font(.system(size: Look.textSm)).foregroundStyle(Look.text2).help(shown.tip).fixedSize()
      .padding(.trailing, Look.space1)
  }
}

extension Rules.MarkTool {
  fileprivate var icon: String {
    switch self {
    case .hand: "hand.raised"
    case .pen: "pencil.tip"
    case .highlight: "highlighter"
    case .note: "note.text"
    case .tick: "checkmark"
    case .cross: "xmark"
    case .eraser: "eraser"
    }
  }
}
