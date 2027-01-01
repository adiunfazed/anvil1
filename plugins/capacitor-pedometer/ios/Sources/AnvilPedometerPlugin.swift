import Foundation
import CoreMotion
import UIKit
import Capacitor

@objc(AnvilPedometerPlugin)
public class AnvilPedometerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AnvilPedometerPlugin"
    public let jsName = "AnvilSteps"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "enable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unwatch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setGoal", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    private let pedometer = CMPedometer()
    private let defaults = UserDefaults.standard
    private let enabledKey = "anvil.nativeStepsEnabled"
    private let sinceKey = "anvil.nativeStepsSince"
    private let goalKey = "anvil.stepsGoal"
    private var watching = false

    @objc func status(_ call: CAPPluginCall) {
        makeStatus(call: call, forceEnabled: nil)
    }

    @objc func enable(_ call: CAPPluginCall) {
        guard CMPedometer.isStepCountingAvailable() else {
            call.resolve(["sensor": false, "permission": "prompt", "on": false, "days": [], "since": 0])
            return
        }
        defaults.set(true, forKey: enabledKey)
        if defaults.double(forKey: sinceKey) == 0 {
            defaults.set(Date().timeIntervalSince1970 * 1000, forKey: sinceKey)
        }
        // The first Core Motion query triggers Apple's system permission prompt. Read the
        // authorization state only after that callback, otherwise the first tap can look denied.
        let start = Calendar.current.startOfDay(for: Date())
        pedometer.queryPedometerData(from: start, to: Date()) { [weak self] _, _ in
            self?.makeStatus(call: call, forceEnabled: true)
        }
    }

    @objc func disable(_ call: CAPPluginCall) {
        pedometer.stopUpdates()
        watching = false
        defaults.set(false, forKey: enabledKey)
        makeStatus(call: call, forceEnabled: false)
    }

    @objc func watch(_ call: CAPPluginCall) {
        guard defaults.bool(forKey: enabledKey), CMPedometer.isStepCountingAvailable() else {
            call.resolve()
            return
        }
        if !watching {
            watching = true
            pedometer.startUpdates(from: Calendar.current.startOfDay(for: Date())) { [weak self] data, error in
                guard let self = self, error == nil, let data = data else { return }
                let date = self.dayKey(Date())
                self.notifyListeners("change", data: ["date": date, "steps": data.numberOfSteps.intValue])
            }
        }
        call.resolve()
    }

    @objc func unwatch(_ call: CAPPluginCall) {
        pedometer.stopUpdates()
        watching = false
        call.resolve()
    }

    @objc func setGoal(_ call: CAPPluginCall) {
        let goal = max(1000, min(50000, call.getInt("goal") ?? 8000))
        defaults.set(goal, forKey: goalKey)
        call.resolve()
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }

    private func makeStatus(call: CAPPluginCall, forceEnabled: Bool?) {
        let available = CMPedometer.isStepCountingAvailable()
        let auth = CMPedometer.authorizationStatus()
        let permission: String
        switch auth {
        case .authorized: permission = "granted"
        case .denied, .restricted: permission = "denied"
        default: permission = "prompt"
        }
        let enabled = forceEnabled ?? defaults.bool(forKey: enabledKey)
        guard available, enabled, permission != "denied" else {
            call.resolve([
                "sensor": available, "permission": permission, "on": enabled && permission == "granted",
                "days": zeroDays(), "since": defaults.double(forKey: sinceKey)
            ])
            return
        }

        let calendar = Calendar.current
        let today = calendar.startOfDay(for: Date())
        let group = DispatchGroup()
        let lock = NSLock()
        var totals: [String: Int] = [:]
        for offset in 0..<30 {
            guard let start = calendar.date(byAdding: .day, value: -offset, to: today),
                  let end = calendar.date(byAdding: .day, value: 1, to: start) else { continue }
            group.enter()
            pedometer.queryPedometerData(from: start, to: min(end, Date())) { data, _ in
                if let data = data {
                    lock.lock()
                    totals[self.dayKey(start)] = max(0, data.numberOfSteps.intValue)
                    lock.unlock()
                }
                group.leave()
            }
        }
        group.notify(queue: .main) {
            let days = (0..<30).reversed().compactMap { offset -> [String: Any]? in
                guard let date = calendar.date(byAdding: .day, value: -offset, to: today) else { return nil }
                let key = self.dayKey(date)
                return ["date": key, "steps": totals[key] ?? 0]
            }
            call.resolve([
                "sensor": available, "permission": permission, "on": enabled,
                "days": days, "since": self.defaults.double(forKey: self.sinceKey) * 1000
            ])
        }
    }

    private func zeroDays() -> [[String: Any]] {
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: Date())
        return (0..<30).reversed().compactMap { offset in
            guard let date = calendar.date(byAdding: .day, value: -offset, to: today) else { return nil }
            return ["date": dayKey(date), "steps": 0]
        }
    }

    private func dayKey(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar.current
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone.current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }
}
