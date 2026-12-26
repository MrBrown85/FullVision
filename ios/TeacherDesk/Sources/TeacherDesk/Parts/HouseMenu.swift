import AppKit
import SwiftUI

/// A menu inside a page, drawn as the web's (ui/ActionMenu.tsx, ui/ChoiceMenu.tsx). It is written as SwiftUI's `Menu` is,
/// and that menu is still under it, unseen: it holds the lines, their ticks and what they do, and VoiceOver uses it.
/// `menuKind` says how it looks shut, and `redLines` names the lines that lose something.
struct HouseMenu<Lines: View, Face: View>: View {
  @ViewBuilder let lines: Lines
  @ViewBuilder let face: Face

  init(@ViewBuilder content: () -> Lines, @ViewBuilder label: () -> Face) { (lines, face) = (content(), label()) }

  var body: some View {
    MenuFace {
      face
    } source: {
      Menu {
        // In the house's button style, the Mac drops the words under a line's name.
        lines.buttonStyle(.automatic)
      } label: {
        face
      }
      .menuStyle(.borderlessButton).menuIndicator(.hidden)
    }
  }
}

extension HouseMenu where Face == Text {
  init(_ name: String, @ViewBuilder content: () -> Lines) { (lines, face) = (content(), Text(name)) }
}

extension HouseMenu where Face == Label<Text, Image> {
  init(_ name: String, systemImage: String, @ViewBuilder content: () -> Lines) {
    (lines, face) = (content(), Label(name, systemImage: systemImage))
  }
}

/// One choice from a list (ui/Picker.tsx), written as SwiftUI's `Picker` is, with `labelsHidden()` to hide its name.
struct HousePicker<Value: Hashable, Choices: View>: View {
  let name: String
  @Binding var chosen: Value
  @ViewBuilder let choices: Choices

  @Environment(\.labelsVisibility) private var names
  @Environment(\.keepsMacLook) private var keepsMacLook

  init(_ name: String, selection: Binding<Value>, @ViewBuilder content: () -> Choices) {
    (self.name, _chosen, choices) = (name, selection, content())
  }

  var body: some View {
    if keepsMacLook {
      Picker(name, selection: $chosen) { choices }
    } else if names == .hidden || name.isEmpty {
      box
    } else {
      LabeledContent(name) { box }
    }
  }

  private var box: some View {
    MenuFace(isPicker: true) {
      Group(subviews: choices) { all in
        ZStack(alignment: .leading) {
          // As wide as its longest choice, so choosing moves nothing beside it.
          ForEach(all.prefix(40)) { $0.hidden() }
          all.first { $0.containerValues.tag(for: Value.self) == chosen }
        }
      }
    } source: {
      // Unseen, but the Mac still measures it: with its own edge that takes 8 ms each, and without it 1.
      Picker(name, selection: $chosen) { choices }.pickerStyle(.menu).labelsHidden().buttonStyle(.borderless)
        .menuIndicator(.hidden)
    }
  }
}

extension View {
  /// How the menus in here look shut. Outlined, if this says nothing.
  func menuKind(_ kind: DeskButton.Kind) -> some View { environment(\.menuKind, kind) }

  /// The lines of the menus in here that lose something, by their names.
  func redLines(_ names: String...) -> some View { redLines(names) }
  func redLines(_ names: [String]) -> some View { environment(\.redLines, Set(names)) }
}

extension EnvironmentValues {
  @Entry fileprivate var menuKind = DeskButton.Kind.outline
  @Entry fileprivate var redLines: Set<String> = []
  /// What takes a menu's press lies over its face, so the face can't see the pointer itself.
  @Entry var isMenuUnderPointer = false
}

/// What shows of a shut menu. The system's own is under it, and a press goes to neither: it opens the house's.
private struct MenuFace<Face: View, Source: View>: View {
  var isPicker = false
  @ViewBuilder let face: Face
  @ViewBuilder let source: Source

  @Environment(\.menuKind) private var kind
  @Environment(\.redLines) private var red
  @Environment(\.menuIndicatorVisibility) private var arrow
  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size
  @State private var opener = MenuOpener()
  @State private var isUnderPointer = false

  var body: some View {
    Group {
      if isPicker {
        PickerBox(isDown: opener.isDown) { face }
      } else {
        DeskButtonFace(kind: kind, isPressed: opener.isDown) {
          HStack(spacing: 5) {
            face
            if arrow != .hidden { MenuArrow() }
          }
        }
      }
    }
    .environment(\.isMenuUnderPointer, isUnderPointer)
    .accessibilityHidden(true)
    .background { source }
    .overlay { MenuPress(opener: opener, red: red, isEnabled: isEnabled) }
    // The press is the menu's alone: a heading it is on, which folds at a click, hears it too without this.
    .onTapGesture {}
    .onHover { isUnderPointer = $0 }
    .contentShape(.focusEffect, .rect(cornerRadius: kind == .outline || isPicker ? Look.radiusSm : 6))
    .focusable(isEnabled, interactions: .activate)
    .onKeyPress(keys: [.space, .return, .downArrow, .upArrow]) { _ in
      opener.open(byKeyboard: true)
      return .handled
    }
  }
}

/// The small arrow beside a menu's name.
struct MenuArrow: View {
  var body: some View { Drawing.chevron }
}

private struct PickerBox<Words: View>: View {
  let isDown: Bool
  @ViewBuilder let words: Words

  @Environment(\.isEnabled) private var isEnabled
  @Environment(\.controlSize) private var size
  @Environment(\.buttonSizing) private var room
  @Environment(\.isMenuUnderPointer) private var isOver

  private var isSmall: Bool { size == .small || size == .mini }

  var body: some View {
    // `.controlSize(.large)` is a form's, as its other boxes are.
    let isLarge = size == .large
    let shape = RoundedRectangle(cornerRadius: isLarge ? 10 : Look.radiusSm)
    Hugging(fills: room == .flexible) {
      HStack(spacing: Look.space2) {
        words.lineLimit(1).truncationMode(.tail)
        Spacer(minLength: 0)
        MenuArrow().foregroundStyle(Look.text2)
      }
    }
    .font(
      .system(
        size: isSmall ? Look.textSm : isLarge ? Look.textMd : Look.textBase, weight: isLarge ? .regular : .semibold)
    )
    .foregroundStyle(Look.text)
    .padding(.horizontal, isLarge ? 14 : 10)
    .frame(height: size == .mini ? 24 : isSmall ? 28 : isLarge ? 40 : Look.controlH)
    .background(Look.surface, in: shape)
    .overlay { shape.strokeBorder(isOver && isEnabled ? Look.text3 : Look.border) }
    .compositingGroup()
    .opacity(isEnabled ? isDown ? 0.7 : 1 : 0.45)
    .animation(Look.easeOut(0.12), value: isOver)
  }
}

/// As wide as what is in it, or as the room there is, if that is less. In a set width it fills it.
private struct Hugging: Layout {
  /// It takes all the room there is, with `buttonSizing(.flexible)`.
  var fills = false

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let words = subviews.first else { return .zero }
    let ideal = words.sizeThatFits(.unspecified)
    if fills, let width = proposal.width, width.isFinite { return CGSize(width: width, height: ideal.height) }
    return CGSize(width: min(ideal.width, max(proposal.width ?? ideal.width, 44)), height: ideal.height)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
  }
}

/// Takes the press, and knows the system's menu that is under it.
private struct MenuPress: NSViewRepresentable {
  let opener: MenuOpener
  let red: Set<String>
  let isEnabled: Bool

  func makeNSView(context: Context) -> Pad {
    let pad = Pad()
    opener.pad = pad
    pad.opener = opener
    return pad
  }

  func updateNSView(_ pad: Pad, context: Context) {
    (opener.red, pad.isOn) = (red, isEnabled)
    pad.needsLayout = true
  }

  final class Pad: NSView {
    weak var opener: MenuOpener?
    var isOn = true

    private weak var source: NSPopUpButton?

    /// The system's menu under this. It draws nothing, and the keyboard goes to the face instead. Kept once it is found:
    /// a page can have a hundred menus, and this is asked each time one is laid out.
    @discardableResult func findSource() -> NSPopUpButton? {
      guard let window else { return nil }
      let own = convert(bounds, to: nil).insetBy(dx: -1, dy: -1)
      let isUnder = { (one: NSPopUpButton) in
        let at = one.convert(one.bounds, to: nil)
        return own.contains(NSPoint(x: at.midX, y: at.midY))
      }
      if let source, source.window === window, isUnder(source) { return source }
      source = nearest(below: window.contentView?.superview ?? window.contentView, where: isUnder)
      source?.isTransparent = true
      source?.refusesFirstResponder = true
      return source
    }

    /// Looks from here outward, and beside this first: it is just behind.
    private func nearest(below top: NSView?, where isIt: (NSPopUpButton) -> Bool) -> NSPopUpButton? {
      var searched: NSView = self
      while let around = searched.superview, around !== top {
        let all = around.subviews
        let place = all.firstIndex { $0 === searched } ?? all.count
        for one in all[..<place].reversed() + all[place...].dropFirst() {
          if let found = one.popUp(where: isIt) { return found }
        }
        searched = around
      }
      return nil
    }

    override func layout() {
      super.layout()
      findSource()
    }

    // A press in a window behind opens it at once, as it does in a browser, and one in the top bar never drags the window.
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override var mouseDownCanMoveWindow: Bool { false }

    override func mouseDown(with event: NSEvent) { if isOn { opener?.open(byKeyboard: false) } }
    override func mouseDragged(with event: NSEvent) { opener?.drag(to: NSEvent.mouseLocation, isOver: false) }
    override func mouseUp(with event: NSEvent) { opener?.drag(to: NSEvent.mouseLocation, isOver: true) }
  }
}

extension NSView {
  fileprivate func popUp(where isIt: (NSPopUpButton) -> Bool) -> NSPopUpButton? {
    if let button = self as? NSPopUpButton { return isIt(button) ? button : nil }
    for one in subviews { if let found = one.popUp(where: isIt) { return found } }
    return nil
  }
}

/// Opens one menu, and says while it is open.
@MainActor @Observable
final class MenuOpener {
  private(set) var isDown = false
  @ObservationIgnored fileprivate weak var pad: MenuPress.Pad?
  @ObservationIgnored fileprivate var red: Set<String> = []
  @ObservationIgnored private var board: MenuBoard?

  func open(byKeyboard: Bool) {
    guard board == nil, let pad, let window = pad.window, let source = pad.findSource(), let menu = source.menu else {
      return
    }
    // SwiftUI writes the lines when the Mac says that the menu is about to show.
    _ = menu.delegate?.perform(
      NSSelectorFromString("popUpButtonCell:willShowMenu:"), with: source.cell, with: menu)
    menu.update()
    let lines = MenuLine.all(of: menu, red: red)
    // Nothing to draw: the system's own opens, which is never worse than none.
    guard !lines.isEmpty else { return source.performClick(nil) }
    let board = MenuBoard(lines, under: window.convertToScreen(pad.convert(pad.bounds, to: nil)), of: window)
    board.whenShut = { [weak self] in
      self?.board = nil
      self?.isDown = false
    }
    (self.board, isDown) = (board, true)
    board.show(litFirst: byKeyboard)
  }

  fileprivate func drag(to place: NSPoint, isOver: Bool) { board?.drag(to: place, isOver: isOver) }
}
