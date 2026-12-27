// CTRLpanel desktop widget for Mac: a small panel on the desktop showing the capture
// page (/widget). Control+Option+I brings it to the front with the cursor in the box.
// install-mac.sh compiles this on the Mac.
import AppKit
import Carbon.HIToolbox
import WebKit

let server = Bundle.main.object(forInfoDictionaryKey: "CtrlpanelServer") as? String ?? "https://ctrlpanel.cwmccann.pro"

final class WidgetPanel: NSPanel {
  override var canBecomeKey: Bool { true }
  override var canBecomeMain: Bool { true }
}

/// The strip above the page: drag it to move the widget.
final class DragStrip: NSView {
  override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// Liquid glass behind the page: Apple's own on macOS 26, the classic desktop blur before that.
func glassBackground(frame: NSRect, radius: CGFloat) -> NSView {
  #if compiler(>=6.2)
  if #available(macOS 26.0, *) {
    let glass = NSGlassEffectView(frame: frame)
    glass.cornerRadius = radius
    return glass
  }
  #endif
  let blur = NSVisualEffectView(frame: frame)
  blur.material = .hudWindow
  blur.blendingMode = .behindWindow
  blur.state = .active // stays glass while another app is in front
  let side = radius * 2 + 1
  let mask = NSImage(size: NSSize(width: side, height: side), flipped: false) { rect in
    NSColor.black.setFill()
    NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
    return true
  }
  mask.capInsets = NSEdgeInsets(top: radius, left: radius, bottom: radius, right: radius)
  mask.resizingMode = .stretch
  blur.maskImage = mask
  return blur
}

final class WidgetDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
  private let desktopLevel = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
  private var panel: WidgetPanel!
  private var web: WKWebView!
  private var statusItem: NSStatusItem!
  private var hotKey: EventHotKeyRef?
  private var loaded = false

  func applicationDidFinishLaunching(_ notification: Notification) {
    let size = NSSize(width: 320, height: 430)
    panel = WidgetPanel(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless], backing: .buffered, defer: false)
    panel.isOpaque = false
    panel.backgroundColor = .clear
    panel.appearance = NSAppearance(named: .darkAqua) // light text needs dark glass
    panel.hasShadow = true
    panel.hidesOnDeactivate = false
    panel.isReleasedWhenClosed = false
    panel.level = desktopLevel
    panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
    panel.delegate = self

    let frame = NSRect(origin: .zero, size: size)
    let content = NSView(frame: frame)
    content.addSubview(glassBackground(frame: frame, radius: 26)) // same corner as .shell main in widget.html
    web = WKWebView(frame: frame, configuration: WKWebViewConfiguration())
    web.setValue(false, forKey: "drawsBackground")
    web.navigationDelegate = self
    content.addSubview(web)
    content.addSubview(DragStrip(frame: NSRect(x: 0, y: size.height - 24, width: size.width, height: 24)))
    panel.contentView = content

    if !panel.setFrameUsingName("CtrlpanelWidget"), let screen = NSScreen.main {
      panel.setFrameOrigin(NSPoint(x: screen.visibleFrame.maxX - size.width - 24, y: screen.visibleFrame.maxY - size.height - 24))
    }
    panel.setFrameAutosaveName("CtrlpanelWidget")

    buildMenus()
    registerHotKey()
    load()
    panel.orderFront(nil)
  }

  private func load() {
    guard let url = URL(string: server + "/widget?shell=mac") else { return }
    web.load(URLRequest(url: url))
  }

  private func buildMenus() {
    // An Edit menu is what makes Command+V work, even though this app shows no menu bar.
    let main = NSMenu()
    let editItem = NSMenuItem()
    let edit = NSMenu(title: "Edit")
    edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
    edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
    edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    editItem.submenu = edit
    main.addItem(editItem)
    NSApp.mainMenu = main

    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    statusItem.button?.image = NSImage(systemSymbolName: "square.and.pencil", accessibilityDescription: "CTRLpanel Capture")
    let menu = NSMenu()
    for (title, action) in [("New Idea (⌃⌥I)", #selector(raise)), ("Reload", #selector(reload)), ("Open Task Board", #selector(openBoard))] {
      let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
      item.target = self
      menu.addItem(item)
    }
    menu.addItem(.separator())
    menu.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    statusItem.menu = menu
  }

  private func registerHotKey() {
    var kind = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
      DispatchQueue.main.async { (NSApp.delegate as? WidgetDelegate)?.raise() }
      return noErr
    }, 1, &kind, nil, nil)
    let id = EventHotKeyID(signature: OSType(0x4354_524C), id: 1)
    RegisterEventHotKey(UInt32(kVK_ANSI_I), UInt32(controlKey | optionKey), id, GetApplicationEventTarget(), 0, &hotKey)
  }

  @objc func raise() {
    panel.level = .floating
    NSApp.activate(ignoringOtherApps: true)
    panel.makeKeyAndOrderFront(nil)
    panel.makeFirstResponder(web)
    web.evaluateJavaScript("(document.querySelector('form:not([hidden]) input')||document.body).focus()", completionHandler: nil)
  }
  @objc private func reload() { load() }
  @objc private func openBoard() { if let url = URL(string: server + "/calendar/board") { NSWorkspace.shared.open(url) } }

  func windowDidResignKey(_ notification: Notification) { panel.level = desktopLevel }

  // The Mac may start before its network is up: keep trying until the page has loaded once.
  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loaded = true }
  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    loaded = false
    DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
      if let self = self, !self.loaded { self.load() }
    }
  }
  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
  // The widget only ever shows its own site.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    decisionHandler(action.request.url?.host == URL(string: server)?.host ? .allow : .cancel)
  }
}

let app = NSApplication.shared
let delegate = WidgetDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
