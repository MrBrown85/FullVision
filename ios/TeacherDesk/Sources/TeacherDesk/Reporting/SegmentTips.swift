import AppKit
import SwiftUI

/// Behind a segmented picker: what each part of it says when it is pointed at. SwiftUI has one tip for the whole.
struct SegmentTips: NSViewRepresentable {
  let tips: [String]

  func makeNSView(context: Context) -> NSView { NSView() }

  func updateNSView(_ view: NSView, context: Context) {
    // The picker is beside this only once both are in the window.
    Task { [tips] in
      var over = view.superview
      while let now = over {
        if let picker = Self.picker(in: now, parts: tips.count) {
          for (at, tip) in tips.enumerated() { picker.setToolTip(tip, forSegment: at) }
          return
        }
        over = now.superview
      }
    }
  }

  private static func picker(in view: NSView, parts: Int) -> NSSegmentedControl? {
    if let picker = view as? NSSegmentedControl, picker.segmentCount == parts { return picker }
    return view.subviews.lazy.compactMap { Self.picker(in: $0, parts: parts) }.first
  }
}
