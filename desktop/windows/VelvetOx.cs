using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

internal sealed class VelvetOx : ApplicationContext {
    private readonly NotifyIcon tray;
    private readonly Hotkey hotkey;
    private readonly string origin;
    private const string StartupKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

    [STAThread]
    private static void Main(string[] args) {
        string origin = "https://ctrlpanel.cwmccann.pro";
        if (args.Length == 2 && args[0] == "--preview") {
            Uri preview;
            if (!Uri.TryCreate(args[1], UriKind.Absolute, out preview) || preview.Scheme != "http" ||
                preview.Host != "127.0.0.1") return;
            origin = preview.GetLeftPart(UriPartial.Authority);
        }
        if (args.Contains("--check")) {
            Environment.ExitCode = Browser() == null ? 1 : 0;
            return;
        }
        Application.EnableVisualStyles();
        bool first;
        using (var single = new System.Threading.Mutex(true, @"Local\VelvetOxDesktop", out first)) {
            if (!first) { Open(origin + "/today"); return; }
            Application.Run(new VelvetOx(origin));
        }
    }

    private VelvetOx(string origin) {
        this.origin = origin;
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Today", null, (s,e) => Open(origin + "/today"));
        menu.Items.Add("Capture", null, (s,e) => Open(origin + "/today?capture=1"));
        menu.Items.Add("Studio", null, (s,e) => Open(origin + "/studio"));
        menu.Items.Add(new ToolStripSeparator());
        var startup = new ToolStripMenuItem("Open at sign-in");
        using (var key = Registry.CurrentUser.OpenSubKey(StartupKey)) startup.Checked = key != null && key.GetValue("Velvet Ox") != null;
        startup.Click += (s,e) => {
            using (var key = Registry.CurrentUser.CreateSubKey(StartupKey)) {
                if (startup.Checked) key.DeleteValue("Velvet Ox", false);
                else key.SetValue("Velvet Ox", "\"" + Application.ExecutablePath + "\"");
                startup.Checked = !startup.Checked;
            }
        };
        menu.Items.Add(startup);
        menu.Items.Add("Quit", null, (s,e) => ExitThread());
        tray = new NotifyIcon { Text = "Velvet Ox", Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
            ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (s,e) => Open(origin + "/today");
        hotkey = new Hotkey(() => Open(origin + "/today?capture=1"));
        if (!hotkey.Registered) tray.ShowBalloonTip(3500,"Velvet Ox","Capture is available from the tray. Another app has the capture shortcut.",ToolTipIcon.Info);
        Open(origin + "/today");
    }

    private static string Browser() {
        foreach (string root in new[] {Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)}) {
            foreach (string suffix in new[] {@"Microsoft\Edge\Application\msedge.exe",@"Google\Chrome\Application\chrome.exe"}) {
                var path = Path.Combine(root, suffix);
                if (File.Exists(path)) return path;
            }
        }
        return null;
    }
    private static void Open(string url) {
        var browser = Browser();
        if (browser == null) Process.Start(new ProcessStartInfo(url) {UseShellExecute = true});
        else Process.Start(new ProcessStartInfo(browser, "--app=\"" + url + "\"") {UseShellExecute = false});
    }
    protected override void ExitThreadCore() {
        hotkey.Dispose();
        tray.Visible = false;tray.Dispose();
        base.ExitThreadCore();
    }
    private sealed class Hotkey : NativeWindow, IDisposable {
        [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr handle,int id,uint modifiers,uint key);
        [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr handle,int id);
        private readonly Action action;
        internal readonly bool Registered;
        internal Hotkey(Action action) {
            this.action=action;CreateHandle(new CreateParams());
            Registered=RegisterHotKey(Handle,1,0x4003,(uint)Keys.Space);
        }
        protected override void WndProc(ref Message msg) {
            if(msg.Msg==0x0312 && msg.WParam.ToInt32()==1) action();
            base.WndProc(ref msg);
        }
        public void Dispose() {if(Registered)UnregisterHotKey(Handle,1);DestroyHandle();}
    }
}
