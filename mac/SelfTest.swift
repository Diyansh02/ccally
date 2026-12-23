// Test builds only (mac/build.sh --selftest). Never part of the app people get.
// Runs a script in the page, saves its answer and a picture into the app's own container, then quits.
#if SELFTEST
import Cocoa
import WebKit
@MainActor enum SelfTest {
    static let dir = FileManager.default.temporaryDirectory.appendingPathComponent("selftest")
    static func place(_ name: String) -> URL { let u = dir.appendingPathComponent(name); try? FileManager.default.removeItem(at: u); return u }
    static func run(_ app: App) {
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); print("DIR \(dir.path)")
        for (n, u) in [("bad host", "https://example.com/"), ("wrong path", "https://www.sec.gov/cgi-bin/x"), ("trick host", "https://www.sec.gov.evil.com/files/company_tickers.json"), ("user part", "https://www.sec.gov@evil.com/files/company_tickers.json"), ("plain http", "http://www.sec.gov/files/company_tickers.json"), ("newline", "https://www.sec.gov/files/company_tickers.json\n")] { print("allowlist \(n): \(Lookups.permits(u) ? "FAIL" : "refused")") }
        if let e = ProcessInfo.processInfo.environment["TEST_EMAIL"] { Settings.email = e }
        // a made-up key: saved, read back from the Keychain itself, refused by Finnhub, then forgotten
        let saved = Settings.setKey("selftest-not-a-key"); Settings.cached = nil; print("keychain save and read: \(saved && Settings.key == "selftest-not-a-key" ? "ok" : "FAIL")")
        Task { @MainActor in
            do { _ = try await app.lookups.quote("AAPL"); print("bad key: FAIL, accepted") } catch { print("bad key: \((error as? Problem)?.text ?? "\(error)")") }
            _ = Settings.setKey(""); Settings.cached = nil; print("keychain forget: \(Settings.key.isEmpty ? "ok" : "FAIL")")
            do { _ = try await app.lookups.quote("AAPL"); print("no key: FAIL") } catch { print("no key: \((error as? Problem)?.text ?? "\(error)")") }
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            let js = (try? String(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("selftest.js"), encoding: .utf8)) ?? "return 'no script'"
            do { let r = try await app.web.callAsyncJavaScript(js, arguments: [:], in: nil, contentWorld: .page); print("RESULT \(r ?? "nil")") } catch { print("ERROR \(error)") }
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            print("window visible: \(app.window.occlusionState.contains(.visible)), app active: \(NSApp.isActive)")
            if let r = try? await app.web.callAsyncJavaScript("return document.visibilityState + ' running animations ' + document.getAnimations().filter(a => a.playState === 'running').length + ' opacity ' + getComputedStyle(document.querySelector('#view').firstElementChild).opacity", arguments: [:], in: nil, contentWorld: .page) { print("page: \(r)") }
            if let img = try? await app.web.takeSnapshot(configuration: nil), let t = img.tiffRepresentation, let p = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try? p.write(to: dir.appendingPathComponent("shot.png")) }
            if ProcessInfo.processInfo.environment["TEST_EMAIL"] != nil { Settings.email = "" }
            for f in (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.fileSizeKey])) ?? [] { print("FILE \(f.lastPathComponent) \((try? f.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)") }
            fflush(stdout); NSApp.terminate(nil)
        }
    }
}
#endif
