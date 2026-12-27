// CTRLpanel desktop widget for Windows. Sits on the desktop, behind your windows;
// Ctrl+Alt+I brings it to the front with the cursor in the box. install-windows.ps1
// compiles this file with the C# compiler that ships with Windows (C# 5 syntax only).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;

public class ApiError : Exception {
  public int Status;
  public ApiError(string message, int status) : base(message) { Status = status; }
}
public class TaskItem { public string id, title, column, priority, due; }
public class Listing { public string[] columns; public List<TaskItem> tasks; }
public class Reply { public TaskItem task; public string error; }
public class Config { public string server = "https://ctrlpanel.cwmccann.pro"; public string key; public string column; public double? left; public double? top; }

public class CtrlpanelWidget : Window {
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int ht, uint flags);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int index);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int index, int value);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtr")] static extern IntPtr SetOwner(IntPtr h, int index, IntPtr value);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
  [StructLayout(LayoutKind.Sequential)] struct WindowPos { public IntPtr hwnd, after; public int x, y, cx, cy; public uint flags; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Box box);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int w, int h);
  [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
  [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
  [DllImport("gdi32.dll")] static extern int SetStretchBltMode(IntPtr dc, int mode);
  [DllImport("gdi32.dll")] static extern bool StretchBlt(IntPtr to, int x, int y, int w, int h, IntPtr from, int fx, int fy, int fw, int fh, uint op);
  [StructLayout(LayoutKind.Sequential)] struct Box { public int left, top, right, bottom; }
  sealed class Desk { public int left, top, width, height; public byte[] pixels; } // the desktop at half size, BGRA
  const int Radius = 26;
  static readonly IntPtr Bottom = new IntPtr(1);
  const uint NoMoveSizeActivate = 0x13;

  readonly JavaScriptSerializer json = new JavaScriptSerializer();
  readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
  readonly string file;
  Config config = new Config();
  Listing data;
  TaskItem undo;
  string draftText, draftColumn, draftId; // a failed save keeps its id, so a retry can't add it twice
  bool busy, raised, statusIsError;
  IntPtr handle;

  TextBox text; PasswordBox key; WrapPanel columns; StackPanel tasks; TextBlock status, hint; Button undoButton; FrameworkElement setup, add; Border sheet; Desk desk; bool looking;

  const string Xaml = @"
<Border xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml'
        x:Name='sheet' BorderThickness='1' CornerRadius='26' TextElement.FontFamily='Inter, Segoe UI' TextElement.FontSize='13' TextElement.Foreground='#edf1f5'>
  <Border.BorderBrush><LinearGradientBrush StartPoint='0,0' EndPoint='1,1'><GradientStop Color='#8CFFFFFF'/><GradientStop Color='#2EFFFFFF' Offset='0.35'/><GradientStop Color='#1FFFFFFF' Offset='0.7'/><GradientStop Color='#59FFFFFF' Offset='1'/></LinearGradientBrush></Border.BorderBrush>
  <Border.Resources>
    <LinearGradientBrush x:Key='Lens' StartPoint='0,0' EndPoint='0.3,1'><GradientStop Color='#33FFFFFF'/><GradientStop Color='#12FFFFFF' Offset='0.5'/><GradientStop Color='#1CFFFFFF' Offset='1'/></LinearGradientBrush>
    <LinearGradientBrush x:Key='Rim' StartPoint='0,0' EndPoint='0,1'><GradientStop Color='#70FFFFFF'/><GradientStop Color='#24FFFFFF' Offset='0.5'/><GradientStop Color='#38FFFFFF' Offset='1'/></LinearGradientBrush>
    <LinearGradientBrush x:Key='Red' StartPoint='0,0' EndPoint='0,1'><GradientStop Color='#FF5A60'/><GradientStop Color='#F52229' Offset='0.55'/><GradientStop Color='#DE1A21' Offset='1'/></LinearGradientBrush>
    <Style TargetType='Button'>
      <Setter Property='Foreground' Value='#d3d9df'/><Setter Property='Background' Value='Transparent'/><Setter Property='BorderBrush' Value='Transparent'/><Setter Property='BorderThickness' Value='1'/><Setter Property='Cursor' Value='Hand'/>
      <Setter Property='Template'><Setter.Value><ControlTemplate TargetType='Button'>
        <Border x:Name='b' Background='{TemplateBinding Background}' BorderBrush='{TemplateBinding BorderBrush}' BorderThickness='{TemplateBinding BorderThickness}' CornerRadius='18' Padding='{TemplateBinding Padding}'><ContentPresenter HorizontalAlignment='Center' VerticalAlignment='Center'/></Border>
        <ControlTemplate.Triggers><Trigger Property='IsMouseOver' Value='True'><Setter TargetName='b' Property='Opacity' Value='0.8'/></Trigger><Trigger Property='IsKeyboardFocused' Value='True'><Setter TargetName='b' Property='BorderBrush' Value='#edf1f5'/></Trigger><Trigger Property='IsEnabled' Value='False'><Setter TargetName='b' Property='Opacity' Value='0.45'/></Trigger></ControlTemplate.Triggers>
      </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key='Box' TargetType='Control'><Setter Property='Background' Value='Transparent'/><Setter Property='BorderThickness' Value='0'/><Setter Property='Foreground' Value='#edf1f5'/><Setter Property='VerticalContentAlignment' Value='Center'/><Setter Property='Padding' Value='12,0'/></Style>
  </Border.Resources>
  <DockPanel Margin='16,11,16,14'>
    <Grid x:Name='header' DockPanel.Dock='Top' Background='Transparent' Cursor='SizeAll' Height='26'>
      <TextBlock Text='Capture' FontWeight='SemiBold' VerticalAlignment='Center'/><TextBlock Text='Ctrl+Alt+I' x:Name='hotkey' Foreground='#bac1c9' FontSize='11' HorizontalAlignment='Right' VerticalAlignment='Center'/>
    </Grid>
    <Grid x:Name='setup' DockPanel.Dock='Top' Height='36' Margin='0,4,0,8'><Grid.ColumnDefinitions><ColumnDefinition/><ColumnDefinition Width='Auto'/></Grid.ColumnDefinitions>
      <Border Background='#73070809' BorderBrush='{StaticResource Rim}' BorderThickness='1' CornerRadius='18'><PasswordBox x:Name='key' Style='{StaticResource Box}' CaretBrush='#edf1f5' AutomationProperties.Name='Widget key'/></Border>
      <Button x:Name='connect' Grid.Column='1' Margin='8,0,0,0' Padding='12,0' Background='{StaticResource Red}' BorderBrush='#59FFFFFF' Foreground='White' Content='Connect'/>
    </Grid>
    <Grid x:Name='add' DockPanel.Dock='Top' Height='36' Margin='0,4,0,8'><Grid.ColumnDefinitions><ColumnDefinition/><ColumnDefinition Width='42'/></Grid.ColumnDefinitions>
      <Border Background='#73070809' BorderBrush='{StaticResource Rim}' BorderThickness='1' CornerRadius='18'><Grid><TextBlock x:Name='hint' Text='What&#8217;s on your mind?' Foreground='#bac1c9' Margin='15,0' VerticalAlignment='Center' IsHitTestVisible='False'/><TextBox x:Name='text' Style='{StaticResource Box}' CaretBrush='#edf1f5' MaxLength='600' AutomationProperties.Name='New idea'/></Grid></Border>
      <Button x:Name='addButton' Grid.Column='1' Margin='6,0,0,0' Background='{StaticResource Red}' BorderBrush='#59FFFFFF' Foreground='White' FontSize='17' Content='+' AutomationProperties.Name='Add'/>
    </Grid>
    <WrapPanel x:Name='columns' DockPanel.Dock='Top' Margin='0,0,0,4'/>
    <DockPanel DockPanel.Dock='Bottom' Margin='0,6,0,0' MinHeight='18'><Button x:Name='undo' DockPanel.Dock='Right' Content='Undo' FontSize='12' Padding='8,1' Visibility='Collapsed'/><TextBlock x:Name='status' Foreground='#bac1c9' FontSize='12' TextWrapping='Wrap' VerticalAlignment='Center' AutomationProperties.LiveSetting='Polite'/></DockPanel>
    <ScrollViewer VerticalScrollBarVisibility='Hidden' Focusable='False'><StackPanel x:Name='tasks'/></ScrollViewer>
  </DockPanel>
</Border>";

  public CtrlpanelWidget(string configFile) {
    file = configFile;
    try { if (File.Exists(file)) config = json.Deserialize<Config>(File.ReadAllText(file)) ?? config; } catch (Exception) { /* unreadable: ask for the key again */ }
    Title = "CTRLpanel Capture"; Width = 320; Height = 430;
    WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.NoResize; AllowsTransparency = true; Background = Brushes.Transparent; ShowInTaskbar = false;
    WindowStartupLocation = WindowStartupLocation.Manual;
    var area = SystemParameters.WorkArea;
    Left = config.left ?? area.Right - Width - 24; Top = config.top ?? area.Top + 24;
    // A saved spot on a monitor that has since been unplugged would be unreachable.
    double vl = SystemParameters.VirtualScreenLeft, vt = SystemParameters.VirtualScreenTop;
    if (Left < vl || Top < vt || Left + 80 > vl + SystemParameters.VirtualScreenWidth || Top + 60 > vt + SystemParameters.VirtualScreenHeight) { Left = area.Right - Width - 24; Top = area.Top + 24; }

    var root = (FrameworkElement)XamlReader.Parse(Xaml);
    Content = root; sheet = (Border)root;
    text = (TextBox)root.FindName("text"); key = (PasswordBox)root.FindName("key"); hint = (TextBlock)root.FindName("hint");
    columns = (WrapPanel)root.FindName("columns"); tasks = (StackPanel)root.FindName("tasks"); status = (TextBlock)root.FindName("status");
    undoButton = (Button)root.FindName("undo"); setup = (FrameworkElement)root.FindName("setup"); add = (FrameworkElement)root.FindName("add");

    ((FrameworkElement)root.FindName("header")).MouseLeftButtonDown += delegate { DragMove(); config.left = Left; config.top = Top; Save(); };
    ((Button)root.FindName("connect")).Click += delegate { Connect(); };
    ((Button)root.FindName("addButton")).Click += delegate { Add(); };
    key.KeyDown += (s, e) => { if (e.Key == Key.Enter) Connect(); };
    text.KeyDown += (s, e) => { if (e.Key == Key.Enter) { e.Handled = true; Add(); } };
    text.TextChanged += delegate { hint.Visibility = text.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed; };
    undoButton.Click += delegate { Undo(); };
    PreviewKeyDown += (s, e) => { if (e.Key == Key.Escape) Lower(); };
    Deactivated += delegate { Lower(); };
    Activated += delegate { Refresh(); };

    var menu = new ContextMenu();
    Item(menu, "Refresh", delegate { Refresh(); });
    Item(menu, "Open task board", delegate { Process.Start(config.server + "/calendar/board"); });
    Item(menu, "Change key", delegate { config.key = null; Save(); data = null; Render(); Say("Paste a new key.", false); key.Focus(); });
    Item(menu, "Close widget", delegate { Close(); });
    ContextMenu = menu;

    SourceInitialized += delegate {
      handle = new WindowInteropHelper(this).Handle;
      SetWindowLong(handle, -20, GetWindowLong(handle, -20) | 0x80); // tool window: not in Alt+Tab
      SetOwner(handle, -8, FindWindow("Progman", null));            // owned by the desktop: survives Win+D
      HwndSource.FromHwnd(handle).AddHook(Hook);
      if (!RegisterHotKey(handle, 1, 0x4003, 0x49)) ((TextBlock)root.FindName("hotkey")).Text = ""; // Ctrl+Alt+I taken by another app
      Paint(); Look(); Lower();
    };
    var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(60) };
    timer.Tick += delegate { Refresh(); Look(); };
    LocationChanged += delegate { Paint(); };
    timer.Start();
    Render();
    if (string.IsNullOrEmpty(config.key)) Say("Create a key in CTRLpanel, Settings, Widgets. Then paste it here.", false);
    Loaded += delegate { Refresh(); }; // not before: answers must come back on the window's own thread
  }

  static void Item(ContextMenu menu, string label, RoutedEventHandler click) { var i = new MenuItem { Header = label }; i.Click += click; menu.Items.Add(i); }

  IntPtr Hook(IntPtr h, int msg, IntPtr w, IntPtr l, ref bool handled) {
    if (msg == 0x007E) Look(); // monitors changed
    if (msg == 0x0046 && !raised) { // WM_WINDOWPOSCHANGING: stay behind every other window
      var pos = (WindowPos)Marshal.PtrToStructure(l, typeof(WindowPos));
      if ((pos.flags & 4) == 0) { pos.after = Bottom; Marshal.StructureToPtr(pos, l, false); }
    } else if (msg == 0x001A) { Look(); // a Windows setting changed: wallpaper, transparency
    } else if (msg == 0x0312) { Raise(); handled = true; }
    return IntPtr.Zero;
  }
  public void Raise() { raised = true; Topmost = true; Activate(); if (setup.Visibility == Visibility.Visible) key.Focus(); else text.Focus(); }
  void Lower() { raised = false; Topmost = false; SetWindowPos(handle, Bottom, 0, 0, 0, 0, NoMoveSizeActivate); }

  // Liquid glass. The widget lives right on the desktop, so what is behind it is the desktop
  // itself: take a picture of that, blur it, bend it along the rim like a lens, and tint it.
  // With transparency effects off or high contrast it stays a solid card.
  static bool Clear() {
    if (SystemParameters.HighContrast) return false;
    try { return !0.Equals(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "EnableTransparency", 1)); } catch (Exception) { return true; }
  }
  async void Look() {
    if (looking) return;
    looking = true;
    try { desk = Clear() ? await Task.Run(() => Photograph()) ?? desk : null; } catch (Exception) { /* keep the last picture */ } finally { looking = false; }
    Paint();
  }
  static Desk Photograph() {
    var h = FindWindow("Progman", null); Box box;
    if (h == IntPtr.Zero || !GetWindowRect(h, out box)) return null;
    int w = box.right - box.left, t = box.bottom - box.top, hw = w / 2, ht = t / 2;
    if (hw < 1 || ht < 1) return null;
    IntPtr screen = GetDC(IntPtr.Zero), a = CreateCompatibleDC(screen), b = CreateCompatibleDC(screen), full = CreateCompatibleBitmap(screen, w, t), half = CreateCompatibleBitmap(screen, hw, ht);
    IntPtr oldA = SelectObject(a, full), oldB = SelectObject(b, half);
    try {
      if (full == IntPtr.Zero || half == IntPtr.Zero || !PrintWindow(h, a, 2)) return null;
      SetStretchBltMode(b, 4);
      StretchBlt(b, 0, 0, hw, ht, a, 0, 0, w, t, 0x00CC0020);
      SelectObject(b, oldB);
      var source = new FormatConvertedBitmap(Imaging.CreateBitmapSourceFromHBitmap(half, IntPtr.Zero, Int32Rect.Empty, BitmapSizeOptions.FromEmptyOptions()), PixelFormats.Bgr32, null, 0);
      var shot = new Desk { left = box.left, top = box.top, width = hw, height = ht, pixels = new byte[hw * ht * 4] };
      source.CopyPixels(shot.pixels, hw * 4, 0);
      return shot;
    } finally { SelectObject(a, oldA); SelectObject(b, oldB); DeleteObject(full); DeleteObject(half); DeleteDC(a); DeleteDC(b); ReleaseDC(IntPtr.Zero, screen); }
  }
  // Three passes of a box blur, close to a Gaussian. Edges repeat.
  static float[] Blur(float[] from, int w, int h, int r) {
    var a = from; var b = new float[from.Length];
    for (var pass = 0; pass < 6; pass++) {
      bool across = pass % 2 == 0; int lines = across ? h : w, length = across ? w : h, step = across ? 3 : w * 3, next = across ? w * 3 : 3;
      for (var line = 0; line < lines; line++) for (var c = 0; c < 3; c++) {
        int o = line * next + c; float sum = 0;
        for (var i = -r; i <= r; i++) sum += a[o + Math.Max(0, Math.Min(length - 1, i)) * step];
        for (var i = 0; i < length; i++) {
          b[o + i * step] = sum / (2 * r + 1);
          sum += a[o + Math.Min(length - 1, i + r + 1) * step] - a[o + Math.Max(0, i - r) * step];
        }
      }
      var swap = a == from ? new float[from.Length] : a; a = b; b = swap;
    }
    return a;
  }
  void Paint() {
    Box box;
    if (sheet == null || handle == IntPtr.Zero) return;
    if (desk == null || !GetWindowRect(handle, out box)) {
      sheet.Background = new LinearGradientBrush((Color)ColorConverter.ConvertFromString("#23272C"), (Color)ColorConverter.ConvertFromString("#101215"), 65);
      return;
    }
    const int pad = 24; // extra desktop around the widget, so the blur and the rim have something to pull in
    int w = (box.right - box.left) / 2, h = (box.bottom - box.top) / 2, pw = w + pad * 2, ph = h + pad * 2;
    var raw = new float[pw * ph * 3]; double light = 0;
    for (var y = 0; y < ph; y++) for (var x = 0; x < pw; x++) {
      int sx = Math.Max(0, Math.Min(desk.width - 1, (box.left - desk.left) / 2 - pad + x)), sy = Math.Max(0, Math.Min(desk.height - 1, (box.top - desk.top) / 2 - pad + y));
      int from = (sy * desk.width + sx) * 4, to = (y * pw + x) * 3;
      for (var c = 0; c < 3; c++) raw[to + c] = desk.pixels[from + c];
      light += (raw[to] * 0.07 + raw[to + 1] * 0.72 + raw[to + 2] * 0.21) / 255;
    }
    var soft = Blur(raw, pw, ph, 5); var crisp = Blur(raw, pw, ph, 1);
    var tint = (float)(0.5 + 0.24 * Math.Min(1, light / (pw * ph) * 1.35)); // darker over a bright desktop, so text stays readable
    double r = Radius * (box.right - box.left) / Width / 2, rim = Math.Min(11, r);
    var made = new byte[w * h * 4];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      double dx = Math.Max(0, r - Math.Min(x + .5, w - x - .5)), dy = Math.Max(0, r - Math.Min(y + .5, h - y - .5));
      double distance = Math.Sqrt(dx * dx + dy * dy), slope = distance > r - rim ? Math.Min(1, (distance - r + rim) / rim) : 0, bend = distance > 0 ? 20 * slope * slope / distance : 0;
      int sx = pad + (int)(x + (x < w / 2 ? dx : -dx) * bend), sy = pad + (int)(y + (y < h / 2 ? dy : -dy) * bend);
      int at = (Math.Max(0, Math.Min(ph - 1, sy)) * pw + Math.Max(0, Math.Min(pw - 1, sx))) * 3, to = (y * w + x) * 4;
      float edge = (float)(slope * slope), dark = tint - 0.16f * edge, shine = 14f * Math.Max(0, 1 - (x + y * 1.6f) / (w * 1.1f)) + 16f * edge;
      float bl = soft[at] + (crisp[at] - soft[at]) * edge, g = soft[at + 1] + (crisp[at + 1] - soft[at + 1]) * edge, rd = soft[at + 2] + (crisp[at + 2] - soft[at + 2]) * edge, grey = bl * 0.07f + g * 0.72f + rd * 0.21f;
      made[to] = Tone(bl, grey, dark, 21, shine); made[to + 1] = Tone(g, grey, dark, 18, shine); made[to + 2] = Tone(rd, grey, dark, 16, shine); made[to + 3] = 255;
    }
    var picture = BitmapSource.Create(w, h, 96, 96, PixelFormats.Bgr32, null, made, w * 4); picture.Freeze();
    sheet.Background = new ImageBrush(picture) { Stretch = Stretch.Fill };
  }
  static byte Tone(float value, float grey, float dark, float tint, float shine) { return (byte)Math.Max(0, Math.Min(255, (grey + (value - grey) * 1.45f) * (1 - dark) + tint * dark + shine)); }

  void Save() {
    try { Directory.CreateDirectory(Path.GetDirectoryName(file)); File.WriteAllText(file, json.Serialize(config)); }
    catch (Exception) { Say("Couldn't save the widget's settings on this PC.", true); }
  }
  // Only this Windows account on this PC can read the saved key.
  static string Seal(string s) { return Convert.ToBase64String(ProtectedData.Protect(Encoding.UTF8.GetBytes(s), null, DataProtectionScope.CurrentUser)); }
  static string Open(string s) { return Encoding.UTF8.GetString(ProtectedData.Unprotect(Convert.FromBase64String(s), null, DataProtectionScope.CurrentUser)); }

  async Task<T> Api<T>(string path, object body) {
    string secret;
    try { secret = Open(config.key); } catch (Exception) { throw new ApiError("The saved key can't be read. Paste it again.", 401); }
    var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, config.server + "/api/widget/" + path);
    request.Headers.TryAddWithoutValidation("Authorization", "Bearer " + secret);
    if (body != null) request.Content = new StringContent(json.Serialize(body), Encoding.UTF8, "application/json");
    HttpResponseMessage response; string raw;
    try { response = await http.SendAsync(request); raw = await response.Content.ReadAsStringAsync(); }
    catch (Exception) { throw new ApiError("No connection. Your text is still here.", 0); }
    if (!response.IsSuccessStatusCode) {
      string message = null;
      try { message = json.Deserialize<Reply>(raw).error; } catch (Exception) { }
      throw new ApiError(message ?? "CTRLpanel didn't answer. Try again.", (int)response.StatusCode);
    }
    try { return json.Deserialize<T>(raw); } catch (Exception) { throw new ApiError("CTRLpanel sent an unexpected answer. Try again.", 0); }
  }

  void Say(string message, bool error) { status.Text = message; statusIsError = error; status.Foreground = Paint(error ? "#ffb0b3" : "#bac1c9"); }
  void Failed(ApiError e) { if (e.Status == 401) { config.key = null; Save(); data = null; Render(); } Say(e.Message, true); }
  static Brush Paint(string hex) { return (Brush)new BrushConverter().ConvertFromString(hex); }

  async void Refresh() {
    if (busy || string.IsNullOrEmpty(config.key)) return;
    try {
      var next = await Api<Listing>("tasks", null);
      if (busy || next == null || next.columns == null) return;
      data = next;
      if (!data.columns.Contains(config.column)) config.column = data.columns.FirstOrDefault();
      if (statusIsError && draftId == null) Say("", false);
      Render();
    } catch (ApiError e) { if (!busy) Failed(e); }
  }
  async Task Change(Func<Task> work) {
    if (busy) return;
    busy = true;
    try { await work(); } catch (ApiError e) { Failed(e); } finally { busy = false; }
    Refresh();
  }
  async void Connect() {
    var value = key.Password.Trim();
    if (!Regex.IsMatch(value, "^ctpw_[a-f0-9]{48}$")) { Say("That doesn't look like a widget key. It starts with ctpw_.", true); return; }
    key.Clear(); config.key = Seal(value); Save(); Say("", false); Render(); text.Focus();
    await Task.Yield(); Refresh();
  }
  async void Add() {
    var value = text.Text.Trim();
    if (value.Length == 0) return;
    await Change(async () => {
      if (draftId == null || draftText != value || draftColumn != config.column) { draftText = value; draftColumn = config.column; draftId = Guid.NewGuid().ToString(); }
      var reply = await Api<Reply>("tasks", new Dictionary<string, object> { { "text", value }, { "column", draftColumn }, { "id", draftId }, { "today", DateTime.Now.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) } });
      draftId = null; undo = null;
      if (text.Text.Trim() == value) text.Clear(); // keep anything typed while it was saving
      if (data != null && !data.tasks.Any(t => t.id == reply.task.id)) data.tasks.Insert(0, reply.task);
      Say("Added to " + reply.task.column, false); Render();
    });
  }
  async void Finish(TaskItem task) {
    await Change(async () => { await Api<Reply>("move", new Dictionary<string, object> { { "id", task.id } }); undo = task; data.tasks.RemoveAll(t => t.id == task.id); Say("Finished: " + task.title, false); Render(); });
  }
  async void Undo() {
    var task = undo; if (task == null) return;
    await Change(async () => { await Api<Reply>("move", new Dictionary<string, object> { { "id", task.id }, { "column", task.column } }); undo = null; Say("Put back.", false); Render(); });
  }

  void Render() {
    var connected = !string.IsNullOrEmpty(config.key);
    setup.Visibility = connected ? Visibility.Collapsed : Visibility.Visible;
    add.Visibility = connected ? Visibility.Visible : Visibility.Collapsed;
    undoButton.Visibility = undo == null ? Visibility.Collapsed : Visibility.Visible;
    columns.Children.Clear(); tasks.Children.Clear();
    if (data == null) return;
    foreach (var name in data.columns) {
      var pick = name; var on = name == config.column;
      var b = new Button { Content = name, FontSize = 12, Padding = new Thickness(10, 2, 10, 3), Margin = new Thickness(0, 0, 5, 5), Foreground = Paint(on ? "#ffffff" : "#d3d9df") };
      if (on) { b.Background = (Brush)sheet.FindResource("Lens"); b.BorderBrush = (Brush)sheet.FindResource("Rim"); AutomationProperties.SetItemStatus(b, "Selected"); }
      b.Click += delegate { config.column = pick; Save(); Render(); text.Focus(); };
      columns.Children.Add(b);
    }
    var rows = data.tasks.Where(t => t.column == config.column).ToList();
    if (rows.Count == 0) tasks.Children.Add(new TextBlock { Text = "Nothing in " + config.column + " yet.", Foreground = Paint("#bac1c9"), Margin = new Thickness(0, 10, 0, 0) });
    foreach (var row in rows) {
      var task = row; var line = new DockPanel { Margin = new Thickness(0, 3, 0, 3) };
      var done = new Button { Width = 24, Height = 24, VerticalAlignment = VerticalAlignment.Top, Content = new System.Windows.Shapes.Ellipse { Width = 13, Height = 13, Stroke = Paint("#bac1c9"), StrokeThickness = 1.5, Fill = Brushes.Transparent }, ToolTip = "Finish" };
      AutomationProperties.SetName(done, "Finish " + task.title);
      done.Click += delegate { Finish(task); };
      line.Children.Add(done);
      DateTime due; var note = task.priority == "High" || task.priority == "Urgent" ? task.priority : "";
      var hasDue = DateTime.TryParse(task.due, out due);
      if (hasDue) note += (note == "" ? "" : ", ") + due.ToString("MMM d");
      if (note != "") {
        var meta = new TextBlock { Text = note, FontSize = 11, Margin = new Thickness(8, 5, 0, 0), Foreground = Paint(task.priority == "Urgent" || (hasDue && due < DateTime.Today) ? "#ff9a9e" : "#bac1c9") };
        DockPanel.SetDock(meta, Dock.Right); line.Children.Add(meta);
      }
      line.Children.Add(new TextBlock { Text = task.title, TextWrapping = TextWrapping.Wrap, Margin = new Thickness(5, 3, 0, 0) });
      tasks.Children.Add(line);
    }
  }

  [STAThread] public static void Main(string[] args) {
    var path = args.Length > 0 ? args[0] : Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "widget.json");
    bool first; // one widget per settings file
    using (new Mutex(true, "CtrlpanelWidget-" + Path.GetFullPath(path).ToLowerInvariant().GetHashCode(), out first)) {
      if (!first) return;
      ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
      new Application().Run(new CtrlpanelWidget(path));
    }
  }
}
