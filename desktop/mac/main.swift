import Cocoa
import Carbon

final class Desktop: NSObject, NSApplicationDelegate {
    let origin = "https://ctrlpanel.cwmccann.pro"
    var status: NSStatusItem!
    var hotkey: EventHotKeyRef?
    func open(_ path: String) {
        let url = URL(string: origin + path)!
        for id in ["com.google.Chrome","com.microsoft.edgemac"] {
            if let browser = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) {
                let options = NSWorkspace.OpenConfiguration()
                options.arguments = ["--app=" + url.absoluteString]
                options.createsNewApplicationInstance = true
                NSWorkspace.shared.openApplication(at: browser,configuration: options) { _, error in
                    if error != nil { NSWorkspace.shared.open(url) }
                }
                return
            }
        }
        NSWorkspace.shared.open(url)
    }
    @objc func today() { open("/today") }
    @objc func capture() { open("/today?capture=1") }
    @objc func studio() { open("/studio") }
    @objc func quitApp() { NSApp.terminate(nil) }
    func applicationDidFinishLaunching(_ notification: Notification) {
        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.title = "Velvet Ox"
        let menu = NSMenu()
        for (name, action) in [("Today",#selector(today)),("Capture",#selector(capture)),("Studio",#selector(studio)),("Quit",#selector(quitApp))] {
            let item = NSMenuItem(title:name,action:action,keyEquivalent:"")
            item.target = self
            menu.addItem(item)
        }
        status.menu = menu
        var event = EventTypeSpec(eventClass: OSType(kEventClassKeyboard),eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _,_,context in
            guard let context = context else { return noErr }
            Unmanaged<Desktop>.fromOpaque(context).takeUnretainedValue().capture()
            return noErr
        },1,&event,Unmanaged.passUnretained(self).toOpaque(),nil)
        let id = EventHotKeyID(signature:0x56584F58,id:1)
        RegisterEventHotKey(UInt32(kVK_Space),UInt32(controlKey | optionKey),id,GetApplicationEventTarget(),0,&hotkey)
        today()
    }
    func applicationWillTerminate(_ notification: Notification) {
        if let hotkey = hotkey { UnregisterEventHotKey(hotkey) }
    }
}
let app = NSApplication.shared
let desktop = Desktop()
app.delegate = desktop
app.setActivationPolicy(.accessory)
app.run()
