import Cocoa
import WebKit
import Network

// Doom Scroll native macOS WKWebView companion host.
// Bound strictly to 127.0.0.1 with a per-launch shared token and heartbeat watchdog.

struct FrameSpec: Decodable {
    let x: Double
    let y: Double
    let width: Double
    let height: Double
    let rightInset: Double?
    let bottomInset: Double?
    let isOverlay: Bool?
}

struct StatePayload: Decodable {
    let locked: Bool
    let visible: Bool
    let loginMode: Bool?
    let herdrActive: Bool?
    let url: String?
    let platform: String?
    let muted: Bool?
    let playbackSpeed: Double?
    let autoAdvance: Bool?
    let floating: Bool?
    let frame: FrameSpec?
}

struct CommandPayload: Decodable {
    let command: String
}

struct CookieItem: Decodable {
    let name: String
    let value: String
    let domain: String
    let path: String?
    let secure: Bool?
    let httpOnly: Bool?
    let expires: Double?
}

struct CookiesPayload: Decodable {
    let cookies: [CookieItem]
}

private let injectedControlScript = """
(function() {
  if (window.__doomInstalled) return;
  window.__doomInstalled = true;
  window.__doomLocked = true;
  window.__doomMuted = false;
  window.__doomSpeed = 1;
  window.__doomAutoAdvance = false;
  window.__doomUserPaused = false;
  window.__doomLastAdvanceAt = 0;

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function() {
    if (window.__doomLocked || window.__doomUserPaused) {
      try { this.pause(); if (window.__doomLocked) this.muted = true; } catch (_) {}
      return Promise.resolve();
    }
    try {
      this.muted = Boolean(window.__doomMuted);
      if (this.playbackRate !== window.__doomSpeed) this.playbackRate = window.__doomSpeed;
    } catch (_) {}
    return origPlay.apply(this, arguments);
  };

  document.addEventListener('play', function(e) {
    if (e.target && typeof e.target.pause === 'function') {
      if (window.__doomLocked || window.__doomUserPaused) {
        try { e.target.pause(); if (window.__doomLocked) e.target.muted = true; } catch (_) {}
      } else {
        try {
          e.target.muted = Boolean(window.__doomMuted);
          if (e.target.playbackRate !== window.__doomSpeed) e.target.playbackRate = window.__doomSpeed;
        } catch (_) {}
      }
    }
  }, true);

  document.addEventListener('ended', function(e) {
    if (!window.__doomAutoAdvance || window.__doomLocked) return;
    if (e.target === primaryVideo()) {
      const now = Date.now();
      if (now - window.__doomLastAdvanceAt > 2000) {
        window.__doomLastAdvanceAt = now;
        window.__doomStep(1);
      }
    }
  }, true);

  // Detect seamless video loop wrap-around on TikTok/Reels/Shorts for auto-advance.
  document.addEventListener('timeupdate', function(e) {
    if (!window.__doomAutoAdvance || window.__doomLocked) return;
    const v = e.target;
    if (!v || v.tagName !== 'VIDEO' || v !== primaryVideo()) return;
    const dur = v.duration;
    if (!Number.isFinite(dur) || dur < 2) return;
    const prev = v.__doomPrevTime || 0;
    const cur = v.currentTime || 0;
    v.__doomPrevTime = cur;
    if (prev > dur - 0.7 && cur < 0.5) {
      const now = Date.now();
      if (now - window.__doomLastAdvanceAt > 2000) {
        window.__doomLastAdvanceAt = now;
        window.__doomStep(1);
      }
    }
  }, true);

  function enforceAllMedia() {
    const media = document.querySelectorAll('video, audio');
    media.forEach(function(m) {
      try {
        if (window.__doomLocked) {
          if (!m.paused) m.pause();
          m.muted = true;
        } else {
          m.muted = Boolean(window.__doomMuted);
          if (m.playbackRate !== window.__doomSpeed) m.playbackRate = window.__doomSpeed;
        }
      } catch (_) {}
    });
  }

  document.addEventListener('loadeddata', function() { enforceAllMedia(); recenterLayout(); }, true);
  document.addEventListener('playing', function() { enforceAllMedia(); recenterLayout(); }, true);

  let layoutTimer = null;
  const observer = new MutationObserver(function() {
    enforceAllMedia();
    if (!layoutTimer) {
      layoutTimer = setTimeout(function() { layoutTimer = null; recenterLayout(); }, 120);
    }
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function recenterLayout() {
    if (!window.__doomPlatform) return;
    // Strip leftover left-sidebar offsets/margins so the 9:16 video fills the narrow panel edge-to-edge.
    const mainNodes = document.querySelectorAll('main, [role="main"], #main-content-homepage_hot, div[class*="DivBodyContainer"], div[class*="DivMainContainer"]');
    mainNodes.forEach(function(el) {
      el.style.setProperty('margin-left', '0px', 'important');
      el.style.setProperty('padding-left', '0px', 'important');
      el.style.setProperty('padding-right', '0px', 'important');
      el.style.setProperty('padding-top', '0px', 'important');
      el.style.setProperty('left', '0px', 'important');
      el.style.setProperty('width', '100vw', 'important');
      el.style.setProperty('max-width', '100vw', 'important');
    });

    const v = primaryVideo();
    if (!v) return;
    let el = v.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if ((parseFloat(cs.marginLeft) || 0) >= 16) el.style.setProperty('margin-left', '0px', 'important');
      if ((parseFloat(cs.paddingLeft) || 0) >= 16) el.style.setProperty('padding-left', '0px', 'important');
      if ((parseFloat(cs.marginRight) || 0) >= 16) el.style.setProperty('margin-right', '0px', 'important');
      if ((parseFloat(cs.paddingRight) || 0) >= 16) el.style.setProperty('padding-right', '0px', 'important');
      el = el.parentElement;
    }
  }

  function applyCompactStyle(platform) {
    window.__doomPlatform = platform || '';
    let style = document.getElementById('__doom_compact_css');
    if (!style) {
      style = document.createElement('style');
      style.id = '__doom_compact_css';
      (document.head || document.documentElement).appendChild(style);
    }
    const base = `
      html, body { overflow-x: hidden !important; background: #0d1016 !important; scrollbar-width: none !important; margin: 0 !important; padding: 0 !important; }
      ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
    `;
    if (platform === 'shorts') {
      style.textContent = base + `
        ytd-masthead, #masthead-container, tp-yt-app-drawer, ytd-mini-guide-renderer { display: none !important; }
        ytd-page-manager, ytd-shorts, #shorts-container { margin: 0 !important; padding: 0 !important; width: 100vw !important; max-width: 100vw !important; }
      `;
    } else if (platform === 'tiktok') {
      style.textContent = base + `
        div[class*="DivSideNavContainer"], div[data-e2e="nav-container"], div[class*="DivOpenAppBanner"], div[class*="DivFixedTopContainer"], aside, header { display: none !important; }
        div[class*="DivBodyContainer"], div[class*="DivMainContainer"], div[class*="DivOneColumnContainer"], div[class*="DivColumnListContainer"], #main-content-homepage_hot, main {
          margin: 0 !important; padding: 0 !important; left: 0 !important; width: 100vw !important; max-width: 100vw !important; justify-content: center !important;
        }
        article[data-e2e="recommend-list-item-container"] {
          margin: 0 auto !important; padding: 4px 6px !important; width: 100vw !important; max-width: 100vw !important; box-sizing: border-box !important;
        }
        div[class*="DivMediaCardTop"], div[class*="DivVideoContainer"], div[class*="DivPlayerContainer"], div[class*="DivBasicPlayerWrapper"] {
          margin: 0 auto !important; max-width: 100% !important; width: 100% !important;
        }
      `;
    } else if (platform === 'reels') {
      style.textContent = base + `
        div[role="navigation"], nav { display: none !important; }
        main, section { margin-left: 0 !important; padding-left: 0 !important; width: 100vw !important; max-width: 100vw !important; }
      `;
    } else {
      style.textContent = '';
    }
    recenterLayout();
  }

  function primaryVideo() {
    const videos = Array.from(document.querySelectorAll('video'));
    if (!videos.length) return null;
    const vh = window.innerHeight || 600;
    let best = videos[0];
    let bestScore = -1;
    for (const v of videos) {
      const r = v.getBoundingClientRect();
      const vis = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      if (vis > bestScore) { bestScore = vis; best = v; }
    }
    return best;
  }

  window.__doomSetState = function(locked, muted, platform, speed, autoAdvance) {
    const wasLocked = window.__doomLocked;
    window.__doomLocked = Boolean(locked);
    window.__doomMuted = Boolean(muted);
    window.__doomSpeed = Number(speed) > 0 ? Number(speed) : 1;
    window.__doomAutoAdvance = Boolean(autoAdvance);
    if (wasLocked && !window.__doomLocked) window.__doomUserPaused = false;
    try { applyCompactStyle(platform); } catch (_) {}
    enforceAllMedia();
    if (!window.__doomLocked && !window.__doomUserPaused) {
      const v = primaryVideo();
      if (v) {
        try {
          v.muted = window.__doomMuted;
          v.playbackRate = window.__doomSpeed;
          if (v.paused) origPlay.call(v).catch(function() {});
        } catch (_) {}
      }
    }
  };

  window.__doomTogglePause = function() {
    if (window.__doomLocked) return;
    const v = primaryVideo();
    if (!v) return;
    if (v.paused) {
      window.__doomUserPaused = false;
      v.muted = window.__doomMuted;
      origPlay.call(v).catch(function() {});
    } else {
      window.__doomUserPaused = true;
      v.pause();
    }
  };

  window.__doomStep = function(dir) {
    if (window.__doomLocked) return;
    window.__doomUserPaused = false;
    const key = dir > 0 ? 'ArrowDown' : 'ArrowUp';
    const keyCode = dir > 0 ? 40 : 38;
    const target = document.activeElement || document.body || document.documentElement;
    if (target) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key, code: key, keyCode, which: keyCode, bubbles: true }));
    }
    const ytBtn = document.querySelector(dir > 0 ? '#navigation-button-down button' : '#navigation-button-up button');
    if (ytBtn) { ytBtn.click(); return; }
    const ttBtn = document.querySelector(dir > 0 ? 'button[data-e2e="arrow-right"], button[aria-label*="next" i]' : 'button[data-e2e="arrow-left"], button[aria-label*="prev" i]');
    if (ttBtn) { ttBtn.click(); return; }
    window.scrollBy({ top: dir * Math.max(400, window.innerHeight * 0.88), behavior: 'smooth' });
  };
})();
"""

final class DoomWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

final class DoomScrollController: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    private let port: UInt16
    private let token: String
    private var listener: NWListener?

    // Dedicated windows so docked mode NEVER mutates styleMask or leaks a macOS titlebar/shadow.
    private var dockedWindow: DoomWindow!
    private var detachedWindow: DoomWindow!
    private var activeWindow: DoomWindow!
    private var webView: WKWebView!
    private var popupWindows: [NSWindow] = []
    private var heartbeatTimer: Timer?
    private var dockTrackTimer: Timer?
    private var lastHeartbeat = Date()

    private var locked = true
    private var panelRequestedVisible = false
    private var loginMode = false
    private var loginClosedByUser = false
    private var muted = false
    private var playbackSpeed: Double = 1.0
    private var autoAdvance = false
    private var floating = false
    private var currentPlatform = "tiktok"
    private var currentUrl = ""
    private var lastPlatformUrl: [String: String] = [:]
    private var signedIn: [String: Bool] = ["tiktok": false, "reels": false, "shorts": false]
    private var lastAuthCheck = Date.distantPast
    private var lastFrame: FrameSpec?

    init(port: UInt16, token: String) {
        self.port = port
        self.token = token
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        setupWindows()
        setupObservers()
        refreshAuthState(force: true)
        startServer()
        startWatchdog()
    }

    private func setupWindows() {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.mediaTypesRequiringUserActionForPlayback = []
        let userScript = WKUserScript(
            source: injectedControlScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: false
        )
        config.userContentController.addUserScript(userScript)

        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 368, height: 600), configuration: config)
        webView.customUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")

        // 1. Borderless, shadow-free window at .normal level (ordered right above Herdr's window
        //    so Spotlight, Raycast, and macOS notifications stay above it).
        dockedWindow = DoomWindow(
            contentRect: NSRect(x: 200, y: 200, width: 368, height: 600),
            styleMask: [.borderless],
            backing: .buffered,
            defer: false
        )
        dockedWindow.level = .normal
        dockedWindow.isOpaque = true
        dockedWindow.backgroundColor = NSColor(srgbRed: 0.05, green: 0.06, blue: 0.09, alpha: 1.0)
        dockedWindow.hasShadow = false
        dockedWindow.hidesOnDeactivate = false
        dockedWindow.isReleasedWhenClosed = false
        dockedWindow.appearance = NSAppearance(named: .darkAqua)
        dockedWindow.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
        dockedWindow.orderOut(nil)

        // 2. Titled, resizable window used exclusively for floating phone mode and Sign-In mode.
        detachedWindow = DoomWindow(
            contentRect: NSRect(x: 260, y: 160, width: 420, height: 700),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        detachedWindow.level = .floating
        detachedWindow.isOpaque = true
        detachedWindow.backgroundColor = NSColor.black
        detachedWindow.hasShadow = true
        detachedWindow.hidesOnDeactivate = false
        detachedWindow.isReleasedWhenClosed = false
        detachedWindow.appearance = NSAppearance(named: .darkAqua)
        detachedWindow.delegate = self
        detachedWindow.collectionBehavior = [.moveToActiveSpace, .fullScreenAuxiliary]
        detachedWindow.orderOut(nil)

        activeWindow = dockedWindow
        attachWebView(to: dockedWindow)
    }

    private func attachWebView(to target: DoomWindow) {
        let other = (target === dockedWindow) ? detachedWindow! : dockedWindow!
        if other.isVisible { other.orderOut(nil) }
        if webView.superview !== target.contentView {
            webView.removeFromSuperview()
            if let container = target.contentView {
                webView.frame = container.bounds
                webView.autoresizingMask = [.width, .height]
                container.addSubview(webView)
            }
        }
        activeWindow = target
    }

    private func platformDisplayName(_ id: String) -> String {
        switch id {
        case "tiktok": return "TikTok"
        case "reels": return "Instagram Reels"
        case "shorts": return "YouTube Shorts"
        default: return id.capitalized
        }
    }

    private func refreshAuthState(force: Bool = false) {
        let now = Date()
        if !force && now.timeIntervalSince(lastAuthCheck) < 2.5 { return }
        lastAuthCheck = now
        let store = webView.configuration.websiteDataStore.httpCookieStore
        store.getAllCookies { [weak self] cookies in
            guard let self else { return }
            let nowDate = Date()
            var tiktok = false
            var reels = false
            var shorts = false

            for c in cookies {
                if c.value.isEmpty { continue }
                if let exp = c.expiresDate, exp < nowDate { continue }
                let domain = c.domain.lowercased()
                let name = c.name
                if domain.contains("tiktok.com") && (name == "sessionid" || name == "sessionid_ss" || name == "sid_tt" || name == "uid_tt") {
                    tiktok = true
                } else if domain.contains("instagram.com") && (name == "sessionid" || name == "ds_user_id") {
                    reels = true
                } else if (domain.contains("youtube.com") || domain.contains("google.com"))
                    && (name == "SAPISID" || name == "__Secure-1PSID" || name == "__Secure-3PSID" || name == "SID") {
                    shorts = true
                }
            }

            DispatchQueue.main.async {
                self.signedIn["tiktok"] = tiktok
                self.signedIn["reels"] = reels
                self.signedIn["shorts"] = shorts
            }
        }
    }

    private func signedInJson() -> String {
        let t = (signedIn["tiktok"] ?? false) ? "true" : "false"
        let r = (signedIn["reels"] ?? false) ? "true" : "false"
        let s = (signedIn["shorts"] ?? false) ? "true" : "false"
        return "{\"tiktok\":\(t),\"reels\":\(r),\"shorts\":\(s)}"
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if sender === detachedWindow {
            if loginMode {
                loginMode = false
                loginClosedByUser = true
                detachedWindow.orderOut(nil)
                refreshAuthState(force: true)
                applyVisibilityAndMedia()
            } else {
                detachedWindow.orderOut(nil)
            }
            return false
        }
        return true
    }

    private func isHerdrOrSelfFrontmost() -> Bool {
        if dockedWindow.isKeyWindow || detachedWindow.isKeyWindow || NSApp.isActive || popupWindows.contains(where: { $0.isKeyWindow }) {
            return true
        }
        guard let front = NSWorkspace.shared.frontmostApplication else { return true }
        if front.processIdentifier == ProcessInfo.processInfo.processIdentifier { return true }
        let name = (front.localizedName ?? "").lowercased()
        let bundle = (front.bundleIdentifier ?? "").lowercased()
        return name.contains("herdr") || bundle.contains("herdr")
    }

    private func setupObservers() {
        NSWorkspace.shared.notificationCenter.addObserver(
            forName: NSWorkspace.didActivateApplicationNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.applyVisibilityAndMedia()
        }
    }

    private func startWatchdog() {
        heartbeatTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
            guard let self else { return }
            if Date().timeIntervalSince(self.lastHeartbeat) > 15.0 {
                self.shutdown()
            }
        }
    }

    private func updateDockTracker() {
        let shouldTrack = dockedWindow.isVisible && !floating && !loginMode
        if shouldTrack && dockTrackTimer == nil {
            dockTrackTimer = Timer.scheduledTimer(withTimeInterval: 0.03, repeats: true) { [weak self] _ in
                guard let self, let spec = self.lastFrame else { return }
                self.applyDockedFrame(spec)
            }
        } else if !shouldTrack && dockTrackTimer != nil {
            dockTrackTimer?.invalidate()
            dockTrackTimer = nil
        }
    }

    private func liveHerdrWindow() -> (rect: CGRect, number: Int)? {
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else {
            return nil
        }
        var best: (rect: CGRect, number: Int)?
        var bestArea: CGFloat = 0
        for info in list {
            guard let owner = (info[kCGWindowOwnerName as String] as? String)?.lowercased(),
                  owner.contains("herdr"),
                  let layer = info[kCGWindowLayer as String] as? Int, layer == 0,
                  let winNum = info[kCGWindowNumber as String] as? Int,
                  let boundsDict = info[kCGWindowBounds as String] as? NSDictionary,
                  let rect = CGRect(dictionaryRepresentation: boundsDict) else { continue }
            let area = rect.width * rect.height
            if area > bestArea && rect.width >= 300 && rect.height >= 240 {
                bestArea = area
                best = (rect, winNum)
            }
        }
        return best
    }

    private func applyDockedFrame(_ spec: FrameSpec) {
        guard !floating && !loginMode else { return }
        let primaryHeight = NSScreen.screens.first?.frame.height ?? 900
        let width = max(200, spec.width)
        let height = max(200, spec.height)
        var targetX = spec.x
        var targetY = spec.y

        let herdr = liveHerdrWindow()
        if let herdrRect = herdr?.rect {
            if spec.isOverlay == true {
                targetX = Double(herdrRect.origin.x) + (Double(herdrRect.width) - width) / 2.0
                targetY = Double(herdrRect.origin.y) + (Double(herdrRect.height) - height) / 2.0
            } else if let rInset = spec.rightInset, let bInset = spec.bottomInset {
                targetX = Double(herdrRect.maxX) - rInset - width
                targetY = Double(herdrRect.maxY) - bInset - height
            }
        }

        let cocoaY = primaryHeight - (targetY + height)
        let target = NSRect(x: round(targetX), y: round(cocoaY), width: round(width), height: round(height))
        if abs(dockedWindow.frame.origin.x - target.origin.x) >= 0.5
            || abs(dockedWindow.frame.origin.y - target.origin.y) >= 0.5
            || abs(dockedWindow.frame.width - target.width) >= 0.5
            || abs(dockedWindow.frame.height - target.height) >= 0.5 {
            dockedWindow.setFrame(target, display: true)
        }

        // Gently scale narrow docked webviews so desktop TikTok/Reels/Shorts fit edge-to-edge.
        let desiredZoom: CGFloat = width < 410 ? 0.92 : 1.0
        if abs(webView.pageZoom - desiredZoom) > 0.01 {
            webView.pageZoom = desiredZoom
        }
        if dockedWindow.isVisible, let herdrNum = herdr?.number {
            dockedWindow.order(.above, relativeTo: herdrNum)
        }
    }

    private func pushJsMediaState(effectiveLocked: Bool) {
        let lockedLit = effectiveLocked ? "true" : "false"
        let mutedLit = muted ? "true" : "false"
        let autoLit = autoAdvance ? "true" : "false"
        let safePlatform = loginMode ? "" : currentPlatform.replacingOccurrences(of: "'", with: "")
        let js = "window.__doomSetState && window.__doomSetState(\(lockedLit), \(mutedLit), '\(safePlatform)', \(playbackSpeed), \(autoLit));"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func applyVisibilityAndMedia() {
        if loginMode {
            attachWebView(to: detachedWindow)
            webView.pageZoom = 1.0
            detachedWindow.title = "Sign in to \(platformDisplayName(currentPlatform)) — close when done"
            if !detachedWindow.isVisible {
                detachedWindow.setContentSize(NSSize(width: 520, height: 740))
                detachedWindow.center()
                detachedWindow.makeKeyAndOrderFront(nil)
                NSApp.activate(ignoringOtherApps: true)
            }
            pushJsMediaState(effectiveLocked: true)
            updateDockTracker()
            return
        }

        let appInForeground = isHerdrOrSelfFrontmost() || floating
        let shouldShow = !locked && panelRequestedVisible && appInForeground
        if shouldShow {
            if floating {
                attachWebView(to: detachedWindow)
                webView.pageZoom = 1.0
                detachedWindow.title = "Doom Scroll · \(platformDisplayName(currentPlatform))"
                if !detachedWindow.isVisible {
                    if detachedWindow.frame.width < 320 || detachedWindow.frame.height < 480 {
                        detachedWindow.setContentSize(NSSize(width: 390, height: 690))
                    }
                    detachedWindow.orderFront(nil)
                }
            } else {
                attachWebView(to: dockedWindow)
                if let spec = lastFrame {
                    applyDockedFrame(spec)
                }
                if let herdrNum = liveHerdrWindow()?.number {
                    dockedWindow.order(.above, relativeTo: herdrNum)
                } else if !dockedWindow.isVisible {
                    dockedWindow.orderFront(nil)
                }
            }
            pushJsMediaState(effectiveLocked: false)
        } else {
            pushJsMediaState(effectiveLocked: true)
            if dockedWindow.isVisible { dockedWindow.orderOut(nil) }
            if detachedWindow.isVisible { detachedWindow.orderOut(nil) }
        }
        updateDockTracker()
    }

    private func handleState(_ payload: StatePayload) -> Bool {
        lastHeartbeat = Date()
        let wasLocked = locked
        let wasLogin = loginMode
        let prevPlatform = currentPlatform
        let wantLogin = payload.loginMode ?? false
        if !wantLogin {
            loginClosedByUser = false
        }
        let effectiveLogin = wantLogin && !loginClosedByUser

        if !wasLogin, let liveUrl = webView.url?.absoluteString, !liveUrl.isEmpty, liveUrl.hasPrefix("http") {
            lastPlatformUrl[prevPlatform] = liveUrl
        }

        locked = payload.locked
        panelRequestedVisible = payload.visible
        loginMode = effectiveLogin
        if let m = payload.muted { muted = m }
        if let sp = payload.playbackSpeed, sp >= 0.5, sp <= 3.0 { playbackSpeed = sp }
        if let aa = payload.autoAdvance { autoAdvance = aa }
        if let f = payload.floating { floating = f }
        if let p = payload.platform, !p.isEmpty { currentPlatform = p }
        if let frame = payload.frame { lastFrame = frame }

        let targetUrl: String?
        if effectiveLogin {
            targetUrl = payload.url
        } else if !wasLogin && prevPlatform != currentPlatform, let remembered = lastPlatformUrl[currentPlatform] {
            targetUrl = remembered
        } else {
            targetUrl = payload.url
        }

        if let urlStr = targetUrl, !urlStr.isEmpty, urlStr != currentUrl, let url = URL(string: urlStr) {
            currentUrl = urlStr
            webView.load(URLRequest(url: url))
        }

        applyVisibilityAndMedia()
        refreshAuthState(force: wasLogin && !effectiveLogin)

        if !effectiveLogin && !wasLocked && locked && (dockedWindow.isKeyWindow || detachedWindow.isKeyWindow || NSApp.isActive) {
            for app in NSWorkspace.shared.runningApplications {
                let name = (app.localizedName ?? "").lowercased()
                let bundle = (app.bundleIdentifier ?? "").lowercased()
                if name.contains("herdr") || bundle.contains("herdr") {
                    app.activate(options: [])
                    break
                }
            }
        }
        return loginClosedByUser
    }

    private func handleCommand(_ payload: CommandPayload) {
        lastHeartbeat = Date()
        switch payload.command {
        case "next":
            webView.evaluateJavaScript("window.__doomStep && window.__doomStep(1);", completionHandler: nil)
        case "prev":
            webView.evaluateJavaScript("window.__doomStep && window.__doomStep(-1);", completionHandler: nil)
        case "toggle-pause":
            webView.evaluateJavaScript("window.__doomTogglePause && window.__doomTogglePause();", completionHandler: nil)
        case "reload":
            if !locked {
                lastPlatformUrl.removeValue(forKey: currentPlatform)
                webView.reload()
            }
        case "back":
            if webView.canGoBack {
                webView.goBack()
            }
        case "clear-cookies":
            let store = webView.configuration.websiteDataStore
            store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast) { [weak self] in
                guard let self else { return }
                self.lastPlatformUrl.removeAll()
                self.signedIn = ["tiktok": false, "reels": false, "shorts": false]
                if !self.currentUrl.isEmpty {
                    self.webView.reload()
                }
            }
        case "open-current":
            if let url = webView.url {
                NSWorkspace.shared.open(url)
            }
        case "focus-herdr":
            for app in NSWorkspace.shared.runningApplications {
                let name = (app.localizedName ?? "").lowercased()
                let bundle = (app.bundleIdentifier ?? "").lowercased()
                if name.contains("herdr") || bundle.contains("herdr") {
                    app.activate(options: [])
                    break
                }
            }
        default:
            break
        }
    }

    private func handleImportCookies(_ payload: CookiesPayload, completion: @escaping (Int) -> Void) {
        lastHeartbeat = Date()
        let store = webView.configuration.websiteDataStore.httpCookieStore
        let group = DispatchGroup()
        var imported = 0

        for item in payload.cookies {
            var props: [HTTPCookiePropertyKey: Any] = [
                .name: item.name,
                .value: item.value,
                .domain: item.domain,
                .path: item.path ?? "/",
            ]
            if item.secure == true {
                props[.secure] = "TRUE"
            }
            if let exp = item.expires, exp > 0 {
                props[.expires] = Date(timeIntervalSince1970: exp)
            }
            if let cookie = HTTPCookie(properties: props) {
                imported += 1
                group.enter()
                store.setCookie(cookie) {
                    group.leave()
                }
            }
        }

        group.notify(queue: .main) { [weak self] in
            if let self {
                self.refreshAuthState(force: true)
                if !self.currentUrl.isEmpty {
                    self.webView.reload()
                }
            }
            completion(imported)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        refreshAuthState(force: true)
        applyVisibilityAndMedia()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        fputs("doom-scroll-host: WebContent process terminated; reloading\n", stderr)
        if !currentUrl.isEmpty {
            webView.reload()
        }
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        let popupView = WKWebView(frame: NSRect(x: 0, y: 0, width: 520, height: 680), configuration: configuration)
        popupView.customUserAgent = webView.customUserAgent
        popupView.navigationDelegate = self
        popupView.uiDelegate = self
        popupView.autoresizingMask = [.width, .height]

        let popupWin = DoomWindow(
            contentRect: NSRect(x: 240, y: 180, width: 520, height: 680),
            styleMask: [.titled, .closable, .resizable],
            backing: .buffered,
            defer: false
        )
        popupWin.title = "Sign in"
        popupWin.level = .floating
        popupWin.isReleasedWhenClosed = false
        popupWin.appearance = NSAppearance(named: .darkAqua)
        popupWin.contentView = popupView
        popupWin.center()
        popupWin.makeKeyAndOrderFront(nil)
        popupWindows.append(popupWin)
        return popupView
    }

    func webViewDidClose(_ webView: WKWebView) {
        if let idx = popupWindows.firstIndex(where: { $0.contentView === webView }) {
            let win = popupWindows.remove(at: idx)
            win.orderOut(nil)
            win.close()
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        completionHandler()
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        completionHandler(true)
    }

    private func shutdown() {
        dockTrackTimer?.invalidate()
        dockTrackTimer = nil
        pushJsMediaState(effectiveLocked: true)
        dockedWindow.orderOut(nil)
        detachedWindow.orderOut(nil)
        listener?.cancel()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
            NSApp.terminate(nil)
        }
    }

    // MARK: - Loopback HTTP server (127.0.0.1 only)

    private func startServer() {
        let params = NWParameters.tcp
        params.requiredLocalEndpoint = NWEndpoint.hostPort(
            host: NWEndpoint.Host("127.0.0.1"),
            port: NWEndpoint.Port(rawValue: port)!
        )
        do {
            listener = try NWListener(using: params)
        } catch {
            fputs("doom-scroll-host: failed to bind 127.0.0.1:\(port): \(error)\n", stderr)
            exit(1)
        }
        listener?.newConnectionHandler = { [weak self] conn in
            self?.handleConnection(conn)
        }
        listener?.start(queue: .global(qos: .userInitiated))
    }

    private func handleConnection(_ conn: NWConnection) {
        conn.start(queue: .global(qos: .userInitiated))
        receiveHttp(conn: conn, buffer: Data())
    }

    private func receiveHttp(conn: NWConnection, buffer: Data) {
        conn.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self else { conn.cancel(); return }
            var acc = buffer
            if let data { acc.append(data) }

            let sep = Data("\r\n\r\n".utf8)
            if let headerRange = acc.range(of: sep) {
                let headerData = acc[..<headerRange.lowerBound]
                let bodyStart = headerRange.upperBound
                let headerText = String(data: headerData, encoding: .utf8) ?? ""
                var contentLength = 0
                for line in headerText.components(separatedBy: "\r\n").dropFirst() {
                    let pair = line.split(separator: ":", maxSplits: 1)
                    if pair.count == 2 && pair[0].trimmingCharacters(in: .whitespaces).lowercased() == "content-length" {
                        contentLength = Int(pair[1].trimmingCharacters(in: .whitespaces)) ?? 0
                    }
                }
                let receivedBody = acc.count - bodyStart
                if receivedBody >= contentLength {
                    let bodyData = acc[bodyStart..<min(acc.count, bodyStart + contentLength)]
                    let bodyText = String(data: bodyData, encoding: .utf8) ?? ""
                    self.routeHttp(head: headerText, body: bodyText, conn: conn)
                    return
                }
            }

            if isComplete || error != nil || acc.count > 1_048_576 {
                conn.cancel()
                return
            }
            self.receiveHttp(conn: conn, buffer: acc)
        }
    }

    private func sendResponse(_ conn: NWConnection, status: String, body: String) {
        let payload = "HTTP/1.1 \(status)\r\nContent-Type: application/json\r\nContent-Length: \(body.utf8.count)\r\nConnection: close\r\n\r\n\(body)"
        conn.send(content: payload.data(using: .utf8), completion: .contentProcessed { _ in
            conn.cancel()
        })
    }

    private func routeHttp(head: String, body: String, conn: NWConnection) {
        let lines = head.components(separatedBy: "\r\n")
        guard let requestLine = lines.first else {
            sendResponse(conn, status: "400 Bad Request", body: "{\"error\":\"bad_request\"}")
            return
        }
        let tokens = requestLine.split(separator: " ")
        guard tokens.count >= 2 else {
            sendResponse(conn, status: "400 Bad Request", body: "{\"error\":\"bad_request\"}")
            return
        }
        let method = String(tokens[0])
        let path = String(tokens[1])

        var headerToken = ""
        for line in lines.dropFirst() {
            let pair = line.split(separator: ":", maxSplits: 1)
            if pair.count == 2 && pair[0].trimmingCharacters(in: .whitespaces).lowercased() == "x-doom-token" {
                headerToken = pair[1].trimmingCharacters(in: .whitespaces)
            }
        }
        guard headerToken == token else {
            sendResponse(conn, status: "403 Forbidden", body: "{\"error\":\"forbidden\"}")
            return
        }

        if method == "GET" && path == "/health" {
            DispatchQueue.main.async { self.lastHeartbeat = Date() }
            sendResponse(conn, status: "200 OK", body: "{\"ok\":true}")
            return
        }

        if method == "POST" && path == "/state" {
            guard let jsonData = body.data(using: .utf8),
                  let payload = try? JSONDecoder().decode(StatePayload.self, from: jsonData) else {
                sendResponse(conn, status: "400 Bad Request", body: "{\"error\":\"invalid_state\"}")
                return
            }
            DispatchQueue.main.async {
                let loginClosed = self.handleState(payload)
                let auth = self.signedInJson()
                self.sendResponse(conn, status: "200 OK", body: "{\"ok\":true,\"loginClosed\":\(loginClosed ? "true" : "false"),\"signedIn\":\(auth)}")
            }
            return
        }

        if method == "POST" && path == "/command" {
            guard let jsonData = body.data(using: .utf8),
                  let payload = try? JSONDecoder().decode(CommandPayload.self, from: jsonData) else {
                sendResponse(conn, status: "400 Bad Request", body: "{\"error\":\"invalid_command\"}")
                return
            }
            DispatchQueue.main.async { self.handleCommand(payload) }
            sendResponse(conn, status: "200 OK", body: "{\"ok\":true}")
            return
        }

        if method == "POST" && path == "/cookies" {
            guard let jsonData = body.data(using: .utf8),
                  let payload = try? JSONDecoder().decode(CookiesPayload.self, from: jsonData) else {
                sendResponse(conn, status: "400 Bad Request", body: "{\"error\":\"invalid_cookies\"}")
                return
            }
            DispatchQueue.main.async {
                self.handleImportCookies(payload) { count in
                    self.sendResponse(conn, status: "200 OK", body: "{\"ok\":true,\"imported\":\(count)}")
                }
            }
            return
        }

        if method == "POST" && path == "/quit" {
            sendResponse(conn, status: "200 OK", body: "{\"ok\":true}")
            DispatchQueue.main.async { self.shutdown() }
            return
        }

        sendResponse(conn, status: "404 Not Found", body: "{\"error\":\"not_found\"}")
    }
}

func parseArgs() -> (UInt16, String) {
    let args = CommandLine.arguments
    var port: UInt16 = 47290
    var token = ""
    var i = 1
    while i < args.count {
        if args[i] == "--port", i + 1 < args.count, let p = UInt16(args[i + 1]) {
            port = p
            i += 2
        } else if args[i] == "--token", i + 1 < args.count {
            token = args[i + 1]
            i += 2
        } else {
            i += 1
        }
    }
    return (port, token)
}

let (port, token) = parseArgs()
let app = NSApplication.shared
let controller = DoomScrollController(port: port, token: token)
app.delegate = controller
app.run()
