#!/bin/bash
# Builds and starts the CTRLpanel desktop widget on a Mac (macOS 11 or later).
#   curl -fsSL https://ctrlpanel.cwmccann.pro/widgets/install-mac.sh | bash
#   curl -fsSL https://ctrlpanel.cwmccann.pro/widgets/install-mac.sh | bash -s -- --uninstall
set -euo pipefail

main() {
  local server="${CTRLPANEL_SERVER:-https://ctrlpanel.cwmccann.pro}"
  local id="pro.cwmccann.ctrlpanel.widget"
  local app="$HOME/Applications/CTRLpanel Widget.app"
  local agent="$HOME/Library/LaunchAgents/$id.plist"
  local domain
  domain="gui/$(id -u)"

  [ "$(uname)" = "Darwin" ] || { echo "This installer is for a Mac."; exit 1; }

  if [ "${1:-}" = "--uninstall" ]; then
    launchctl bootout "$domain/$id" 2>/dev/null || true
    rm -f "$agent"
    rm -rf "$app"
    echo "CTRLpanel widget removed. Revoke its key in Settings, Widgets."
    return
  fi

  if ! xcode-select -p >/dev/null 2>&1; then
    xcode-select --install || true
    echo "Your Mac needs Apple's free Command Line Tools. Finish the install window that just opened, then run this again."
    exit 1
  fi

  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  curl -fsSL "$server/widgets/mac.swift" -o "$work/main.swift"
  mkdir -p "$work/app/Contents/MacOS"
  echo "Building the widget…"
  xcrun swiftc -swift-version 5 -O "$work/main.swift" -o "$work/app/Contents/MacOS/CtrlpanelWidget" -framework AppKit -framework WebKit -framework Carbon
  cat > "$work/app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$id</string>
  <key>CFBundleName</key><string>CTRLpanel Widget</string>
  <key>CFBundleExecutable</key><string>CtrlpanelWidget</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><true/>
  <key>CtrlpanelServer</key><string>$server</string>
</dict></plist>
PLIST
  codesign --force --sign - "$work/app"

  launchctl bootout "$domain/$id" 2>/dev/null || true
  mkdir -p "$HOME/Applications" "$HOME/Library/LaunchAgents"
  rm -rf "$app"
  mv "$work/app" "$app"
  cat > "$agent" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$id</string>
  <key>ProgramArguments</key><array><string>$app/Contents/MacOS/CtrlpanelWidget</string></array>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
</dict></plist>
PLIST
  # A just-stopped agent can take a moment to clear.
  launchctl bootstrap "$domain" "$agent" 2>/dev/null || { sleep 2; launchctl bootstrap "$domain" "$agent"; }
  echo "CTRLpanel widget installed. Paste your widget key into it."
}
main "$@"
