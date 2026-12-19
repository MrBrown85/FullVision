import AVFoundation
import FullVisionKit
import SwiftUI
import VisionKit

/// Apple's own scanner, looking only for a QR code. The picture is read on the device: nothing of it is kept or sent.
struct ScannerView: View {
  let found: (String) -> Void
  let failed: () -> Void
  @Environment(\.dismiss) private var dismiss

  /// Asks for the camera the first time. False when there is none, or the student said no.
  static func ready() async -> Bool {
    guard DataScannerViewController.isSupported, await AVCaptureDevice.requestAccess(for: .video) else { return false }
    return DataScannerViewController.isAvailable
  }

  var body: some View {
    NavigationStack {
      Camera(found: found, failed: failed)
        .ignoresSafeArea()
        .navigationTitle("Scan Your Card")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
          ToolbarItem(placement: .cancellationAction) { Button("Close", systemImage: "xmark") { dismiss() }.tint(.ink) }
        }
    }
  }
}

private struct Camera: UIViewControllerRepresentable {
  let found: (String) -> Void
  let failed: () -> Void

  func makeCoordinator() -> Coordinator { Coordinator(found: found, failed: failed) }

  func makeUIViewController(context: Context) -> DataScannerViewController {
    let scanner = DataScannerViewController(
      recognizedDataTypes: [.barcode(symbologies: [.qr])], isHighlightingEnabled: true)
    scanner.delegate = context.coordinator
    return scanner
  }
  func updateUIViewController(_ scanner: DataScannerViewController, context: Context) {
    guard !scanner.isScanning, !context.coordinator.over else { return }
    do { try scanner.startScanning() } catch { context.coordinator.fail() }
  }
  static func dismantleUIViewController(_ scanner: DataScannerViewController, coordinator: Coordinator) {
    scanner.stopScanning()
  }

  @MainActor final class Coordinator: NSObject, DataScannerViewControllerDelegate {
    let found: (String) -> Void
    let failed: () -> Void
    private(set) var over = false

    init(found: @escaping (String) -> Void, failed: @escaping () -> Void) {
      (self.found, self.failed) = (found, failed)
    }

    func fail() {
      guard !over else { return }
      over = true
      Task { failed() }  // after the view has finished updating
    }

    func dataScanner(_ scanner: DataScannerViewController, didAdd items: [RecognizedItem], allItems: [RecognizedItem]) {
      for case .barcode(let barcode) in items {
        guard !over, let code = barcode.payloadStringValue.flatMap(CardEntry.scanned) else { continue }
        over = true
        scanner.stopScanning()
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        found(code)
      }
    }
    func dataScanner(
      _ scanner: DataScannerViewController,
      becameUnavailableWithError error: DataScannerViewController.ScanningUnavailable
    ) { fail() }
  }
}
