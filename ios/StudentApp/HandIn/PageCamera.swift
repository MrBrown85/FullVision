import SwiftUI
import VisionKit

/// Apple's own document camera: it finds the page, straightens it, and lets the student look at each one and take it
/// again before Save.
struct PageCamera: UIViewControllerRepresentable {
  /// Each page taken, in order. None when the student pressed Cancel or the camera failed.
  let taken: ([Data]) -> Void

  func makeCoordinator() -> Coordinator { Coordinator(taken: taken) }

  func makeUIViewController(context: Context) -> VNDocumentCameraViewController {
    let camera = VNDocumentCameraViewController()
    camera.delegate = context.coordinator
    return camera
  }
  func updateUIViewController(_ camera: VNDocumentCameraViewController, context: Context) {}

  @MainActor final class Coordinator: NSObject, @MainActor VNDocumentCameraViewControllerDelegate {
    let taken: ([Data]) -> Void
    init(taken: @escaping ([Data]) -> Void) { self.taken = taken }

    func documentCameraViewController(
      _ camera: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan
    ) {
      taken((0..<scan.pageCount).compactMap { scan.imageOfPage(at: $0).jpegData(compressionQuality: 0.95) })
    }
    func documentCameraViewControllerDidCancel(_ camera: VNDocumentCameraViewController) { taken([]) }
    func documentCameraViewController(_ camera: VNDocumentCameraViewController, didFailWithError error: any Error) {
      taken([])
    }
  }
}
