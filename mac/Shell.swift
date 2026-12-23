// The Mac app: a window around the same pages as the website, plus live lookups the browser can't do.
// Rules: the page loads only from inside the app. It can ask for an SEC filing or one stock price, nothing else.
// The email and the Finnhub key stay on this side and are never handed to the page.
import Cocoa
import Security
import WebKit

let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Fella"
let scheme = "fella"

// MARK: settings: the email in preferences, the key in the Keychain
enum Settings {
    static var email: String {
        get { UserDefaults.standard.string(forKey: "secContact") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "secContact") }
    }
    static func validEmail(_ s: String) -> Bool { s.count < 200 && s.range(of: "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\\z", options: .regularExpression) != nil }
    private static var query: [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Bundle.main.bundleIdentifier ?? appName, kSecAttrAccount as String: "finnhub"] }
    static var cached: String?
    static var key: String {
        if let c = cached { return c }
        var q = query, out: CFTypeRef?; q[kSecReturnData as String] = true
        let got = SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? (out as? Data).flatMap { String(data: $0, encoding: .utf8) } ?? "" : ""
        cached = got; return got
    }
    static func setKey(_ v: String) -> Bool {
        SecItemDelete(query as CFDictionary); cached = v; if v.isEmpty { return true }
        var q = query; q[kSecValueData as String] = Data(v.utf8); q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let ok = SecItemAdd(q as CFDictionary, nil) == errSecSuccess; if !ok { cached = nil }; return ok
    }
}

struct Problem: Error { let text: String; init(_ t: String) { text = t } }

// MARK: lookups: only these addresses, only GET, no redirects elsewhere
final class Lookups: NSObject, URLSessionTaskDelegate {
    static let allowed = [
        "^https://data\\.sec\\.gov/api/xbrl/companyfacts/CIK[0-9]{10}\\.json\\z",
        "^https://www\\.sec\\.gov/files/company_tickers\\.json\\z",
        "^https://www\\.sec\\.gov/Archives/edgar/data/[0-9]{1,10}/[0-9]{18}/(FilingSummary\\.xml|R[0-9]{1,4}\\.htm)\\z",
    ]
    static func permits(_ url: String) -> Bool { allowed.contains { url.range(of: $0, options: .regularExpression) != nil } }
    private lazy var session: URLSession = {
        let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 30; c.httpCookieStorage = nil; c.httpShouldSetCookies = false
        return URLSession(configuration: c, delegate: self, delegateQueue: nil)
    }()
    private var next = Date.distantPast
    func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }

    @MainActor private func turn() async { // at most 8 requests a second; SEC allows 10
        let now = Date(), at = max(now, next); next = at.addingTimeInterval(0.125)
        if at > now { try? await Task.sleep(nanoseconds: UInt64(at.timeIntervalSince(now) * 1e9)) }
    }
    private func get(_ url: URL, _ headers: [String: String], _ who: String) async throws -> Data {
        await turn(); var r = URLRequest(url: url); headers.forEach { r.setValue($1, forHTTPHeaderField: $0) }
        let got: (Data, URLResponse); do { got = try await session.data(for: r) } catch { throw Problem("I couldn’t reach \(who).") }
        let code = (got.1 as? HTTPURLResponse)?.statusCode ?? 0
        guard code == 200 else { throw Problem(code == 404 ? "\(who) has nothing for that." : code == 429 ? "\(who) says we asked too often. Wait a minute." : "\(who) refused the request (\(code)). Check Data Settings.") }
        guard got.0.count < 60_000_000 else { throw Problem("That file is too large.") }; return got.0
    }
    func sec(_ url: String) async throws -> String {
        guard Lookups.permits(url), let u = URL(string: url) else { throw Problem("That address isn’t allowed.") }
        guard Settings.validEmail(Settings.email) else { throw Problem("SEC lookups are off. Add your email in Data Settings.") }
        return String(decoding: try await get(u, ["User-Agent": "\(appName) \(Settings.email)"], "SEC EDGAR"), as: UTF8.self)
    }
    func quote(_ t: String) async throws -> [String: Any] {
        guard t.range(of: "^[A-Z0-9.\\-]{1,10}\\z", options: .regularExpression) != nil else { throw Problem("That does not look like a ticker.") }
        let key = Settings.key; guard !key.isEmpty else { throw Problem("Share prices are off. Add a Finnhub key in Data Settings, or type the price.") }
        let d = try await get(URL(string: "https://finnhub.io/api/v1/quote?symbol=\(t.replacingOccurrences(of: "-", with: "."))")!, ["X-Finnhub-Token": key], "Finnhub")
        guard let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let c = j["c"] as? Double, let at = j["t"] as? Double, c > 0, at > 0 else { throw Problem("Finnhub has no price for \(t).") }
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "America/New_York"); f.dateFormat = "yyyy-MM-dd"
        return ["price": c, "date": f.string(from: Date(timeIntervalSince1970: at)), "at": at * 1000]
    }
    func beta(_ t: String) async throws -> Double {
        guard t.range(of: "^[A-Z0-9.\\-]{1,10}\\z", options: .regularExpression) != nil, !Settings.key.isEmpty else { throw Problem("No beta for that.") }
        let d = try await get(URL(string: "https://finnhub.io/api/v1/stock/metric?symbol=\(t.replacingOccurrences(of: "-", with: "."))&metric=all")!, ["X-Finnhub-Token": Settings.key], "Finnhub")
        guard let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let m = j["metric"] as? [String: Any], let b = m["beta"] as? Double else { throw Problem("No beta for that.") }
        return b
    }
}

// MARK: the page's own files, read from inside the app
final class Files: NSObject, WKURLSchemeHandler {
    let root = Bundle.main.resourceURL!.appendingPathComponent("web").standardizedFileURL
    static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "json": "application/json; charset=utf-8", "png": "image/png", "svg": "image/svg+xml", "woff2": "font/woff2"]
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!, path = url.path == "/" || url.path.isEmpty ? "/index.html" : url.path, file = root.appendingPathComponent(path).standardizedFileURL
        let type = Files.types[file.pathExtension], ok = url.host == "app" && file.path.hasPrefix(root.path + "/") && type != nil, body = ok ? try? Data(contentsOf: file) : nil
        let res = HTTPURLResponse(url: url, statusCode: body == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": type ?? "text/plain", "Content-Length": String(body?.count ?? 0), "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache"])!
        task.didReceive(res); task.didReceive(body ?? Data()); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

// MARK: the app
@MainActor final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandlerWithReply {
    let lookups = Lookups(); var window: NSWindow!, web: WKWebView!, panel: NSWindow?, email = NSTextField(), key = NSSecureTextField(), note = NSTextField(wrappingLabelWithString: "")

    func applicationDidFinishLaunching(_ n: Notification) {
        menus()
        let c = WKWebViewConfiguration(); c.setURLSchemeHandler(Files(), forURLScheme: scheme); c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "fella")
        c.preferences.javaScriptCanOpenWindowsAutomatically = false
        web = WKWebView(frame: .zero, configuration: c); web.navigationDelegate = self; web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 840), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = appName; window.contentView = web; window.minSize = NSSize(width: 420, height: 600); window.isReleasedWhenClosed = false; window.center(); window.setFrameAutosaveName("main"); window.makeKeyAndOrderFront(nil)
        web.load(URLRequest(url: URL(string: "\(scheme)://app/index.html")!)); NSApp.activate(ignoringOtherApps: true)
        #if SELFTEST
        SelfTest.run(self)
        #endif
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }

    // what the page may ask for
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == scheme, m.frameInfo.securityOrigin.host == "app", let b = m.body as? [String: Any], let op = b["op"] as? String else { return (nil, "Not allowed.") }
        do {
            switch op {
            case "status": return (["sec": Settings.validEmail(Settings.email), "finnhub": !Settings.key.isEmpty], nil)
            case "sec": return (try await lookups.sec(b["url"] as? String ?? ""), nil)
            case "quote": return (try await lookups.quote(b["t"] as? String ?? ""), nil)
            case "beta": return (try await lookups.beta(b["t"] as? String ?? ""), nil)
            case "settings": settings(); return (true, nil)
            default: return (nil, "Not allowed.")
            }
        } catch { return (nil, (error as? Problem)?.text ?? "That lookup failed.") }
    }

    // links open in the reader's browser; nothing outside the app loads in this window
    private func outside(_ u: URL?) { if let u, u.scheme == "https" { NSWorkspace.shared.open(u) } }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let u = a.request.url else { return .cancel }
        if a.shouldPerformDownload { return u.scheme == "blob" || u.scheme == "data" ? .download : .cancel }
        if u.scheme == scheme && u.host == "app" { return .allow }
        if u.scheme == "blob" { return .download }
        if a.navigationType == .linkActivated { outside(u) }; return .cancel
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { outside(a.request.url); return nil }

    // PDF and Excel files: the reader chooses where they go
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String) async -> URL? {
        #if SELFTEST
        return SelfTest.place(name)
        #else
        let p = NSSavePanel(); p.nameFieldStringValue = name; p.canCreateDirectories = true
        guard await p.beginSheetModal(for: window) == .OK, let u = p.url else { return nil }
        try? FileManager.default.removeItem(at: u); return u // the panel has already asked about replacing it
        #endif
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { if (e as NSError).code != NSURLErrorCancelled { let a = NSAlert(); a.messageText = "The file did not save."; a.informativeText = e.localizedDescription; a.runModal() } }

    // MARK: settings window
    @objc func settings() {
        if panel == nil {
            let p = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 460, height: 330), styleMask: [.titled, .closable], backing: .buffered, defer: false); p.title = "Data Settings"; p.isReleasedWhenClosed = false
            let label = { (s: String, bold: Bool) -> NSTextField in let l = NSTextField(wrappingLabelWithString: s); l.font = bold ? .boldSystemFont(ofSize: 13) : .systemFont(ofSize: 11); l.textColor = bold ? .labelColor : .secondaryLabelColor; l.preferredMaxLayoutWidth = 420; return l }
            email.placeholderString = "you@example.com"; key.placeholderString = "Finnhub key (optional)"
            for f in [email, key] { f.translatesAutoresizingMaskIntoConstraints = false; f.widthAnchor.constraint(equalToConstant: 420).isActive = true }
            let save = NSButton(title: "Save", target: self, action: #selector(saveSettings)); save.keyEquivalent = "\r"; let forget = NSButton(title: "Forget both", target: self, action: #selector(forgetSettings))
            let s = NSStackView(views: [label("Email for live SEC lookups", true), email, label("The SEC asks every program for a contact email. It is sent to sec.gov with each lookup and nowhere else.", false), label("Finnhub key for share prices", true), key, label("Get your own free key at finnhub.io. The free plan is described as personal use only. It is kept in this Mac’s Keychain and sent to finnhub.io only. Without one, you type prices yourself.", false), note, NSStackView(views: [save, forget])])
            s.orientation = .vertical; s.alignment = .leading; s.spacing = 8; s.setCustomSpacing(18, after: s.arrangedSubviews[2]); s.edgeInsets = NSEdgeInsets(top: 18, left: 20, bottom: 18, right: 20); p.contentView = s; p.center(); panel = p
        }
        email.stringValue = Settings.email; key.stringValue = ""; note.stringValue = Settings.key.isEmpty ? "No Finnhub key saved." : "A Finnhub key is saved. Leave the box empty to keep it."; panel?.makeKeyAndOrderFront(nil)
    }
    @objc func saveSettings() {
        let e = email.stringValue.trimmingCharacters(in: .whitespacesAndNewlines), k = key.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        guard e.isEmpty || Settings.validEmail(e) else { note.stringValue = "That doesn’t look like an email address."; return }
        guard k.isEmpty || k.range(of: "^[A-Za-z0-9_-]{8,100}\\z", options: .regularExpression) != nil else { note.stringValue = "That doesn’t look like a Finnhub key."; return }
        Settings.email = e; if !k.isEmpty && !Settings.setKey(k) { note.stringValue = "The Keychain wouldn’t save the key."; return }
        key.stringValue = ""; panel?.close(); web.reload()
    }
    @objc func forgetSettings() { Settings.email = ""; _ = Settings.setKey(""); email.stringValue = ""; key.stringValue = ""; note.stringValue = "Both are gone from this Mac."; web.reload() }

    private func menus() {
        let bar = NSMenu(), add = { (title: String, items: [(String, Selector, String)]) -> Void in let i = NSMenuItem(), m = NSMenu(title: title); items.forEach { m.addItem($0.0.isEmpty ? .separator() : NSMenuItem(title: $0.0, action: $0.1, keyEquivalent: $0.2)) }; i.submenu = m; bar.addItem(i) }, gap = ("", #selector(NSApplication.hide(_:)), "")
        add(appName, [("About \(appName)", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), gap, ("Data Settings…", #selector(settings), ","), gap, ("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), ("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q")])
        // no Undo here: the page has its own, on the same keys
        add("Edit", [("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
        add("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Close", #selector(NSWindow.performClose(_:)), "w"), ("Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")])
        NSApp.mainMenu = bar
    }
}

@main struct Main { @MainActor static func main() { let a = NSApplication.shared, d = App(); a.setActivationPolicy(.regular); a.delegate = d; withExtendedLifetime(d) { a.run() } } }
