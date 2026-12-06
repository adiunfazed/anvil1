import Foundation
import UIKit
import Photos
import Capacitor

@objc(AnvilMediaPlugin)
public class AnvilMediaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AnvilMediaPlugin"
    public let jsName = "AnvilMedia"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise)
    ]

    @objc func shareImage(_ call: CAPPluginCall) {
        guard let image = imageFrom(call) else {
            call.reject("Workout card image is invalid")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let controller = self.topController() else {
                call.reject("Could not open the share menu")
                return
            }
            let sheet = UIActivityViewController(activityItems: [image], applicationActivities: nil)
            if let popover = sheet.popoverPresentationController {
                popover.sourceView = controller.view
                popover.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 1, height: 1)
                popover.permittedArrowDirections = []
            }
            sheet.completionWithItemsHandler = { _, _, _, error in
                if let error = error { call.reject("Sharing failed", nil, error) }
                else { call.resolve(["shared": true]) }
            }
            controller.present(sheet, animated: true)
        }
    }

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let image = imageFrom(call) else {
            call.reject("Workout card image is invalid")
            return
        }
        let save: (PHAuthorizationStatus) -> Void = { status in
            guard status == .authorized else {
                call.reject("Allow ANVIL to add photos in iPhone Settings to save workout cards")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAsset(from: image)
            }) { success, error in
                if success { call.resolve(["saved": true, "location": "Photos"]) }
                else { call.reject("Could not save workout card to Photos", nil, error) }
            }
        }
        if #available(iOS 14, *) {
            let current = PHPhotoLibrary.authorizationStatus(for: .addOnly)
            if current == .notDetermined {
                PHPhotoLibrary.requestAuthorization(for: .addOnly, handler: save)
            } else {
                save(current)
            }
        } else {
            let current = PHPhotoLibrary.authorizationStatus()
            if current == .notDetermined {
                PHPhotoLibrary.requestAuthorization(for: save)
            } else {
                save(current)
            }
        }
    }

    private func imageFrom(_ call: CAPPluginCall) -> UIImage? {
        guard let encoded = call.getString("base64"),
              let data = Data(base64Encoded: encoded),
              let image = UIImage(data: data) else { return nil }
        return image
    }

    private func topController() -> UIViewController? {
        var controller = bridge?.viewController
        while let presented = controller?.presentedViewController { controller = presented }
        return controller
    }
}
