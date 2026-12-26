import AppKit
import SwiftUI
import TeacherKit

/// Which card the keyboard is in, and where.
struct CardPlace {
  let id: Door.AssessmentId
  let at: CardFocus

  var isScore: Bool {
    if case .box(let box) = at, case .score = box.what { true } else { false }
  }
}

/// With one student picked, ← and → go to the one before or after in the class list as it is searched
/// (features/assignments/web/useSteps.ts). A box of words, a switch or a sheet keeps them for itself. A score's box does
/// not: there is nothing to move through but a few figures.
struct StepKeys: NSViewRepresentable {
  let model: AssignmentsModel

  func makeNSView(context: Context) -> Listener { Listener(model) }
  func updateNSView(_ view: Listener, context: Context) {}
  static func dismantleNSView(_ view: Listener, coordinator: ()) { view.stop() }

  final class Listener: NSView {
    private let model: AssignmentsModel
    private var watching: Any?

    init(_ model: AssignmentsModel) {
      self.model = model
      super.init(frame: .zero)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    func stop() {
      if let watching { NSEvent.removeMonitor(watching) }
      watching = nil
    }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      stop()
      guard window != nil else { return }
      watching = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] key in
        MainActor.assumeIsolated { self?.takes(key) == true } ? nil : key
      }
    }

    private func takes(_ key: NSEvent) -> Bool {
      guard let window, key.window === window, window.attachedSheet == nil, model.desk.making == nil,
        key.modifierFlags.isDisjoint(with: [.command, .control, .option, .shift]),
        let by = [123: -1, 124: 1][Int(key.keyCode)]
      else { return false }
      switch window.firstResponder {
      case is NSTextView: guard model.keyboard?.isScore == true else { return false }
      case is NSTableView: break
      case is NSControl: return false
      default: break
      }
      return model.stepByKey(by)
    }
  }
}
