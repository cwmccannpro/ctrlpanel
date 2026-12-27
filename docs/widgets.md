# Quick-capture widgets

Write an idea from the desktop or phone and it lands on your main CTRLpanel task board. New ideas go to the board's first list unless you pick another. `@friday` and `!high` work as they do in the app.

Create one key per device in **Settings → Widgets**. That page also has the commands below. A key can only list, add, move and finish tasks on the main board. Revoke it there if a device is lost.

## Windows

Run `public/widgets/install-windows.ps1`, or the command from Settings. It compiles the widget with Windows' own C# compiler, puts it in `%USERPROFILE%\.ctrlpanel\widget` and starts it at sign-in.

- It stays on the desktop behind your windows. **Ctrl+Alt+I** brings it forward; Esc sends it back.
- Drag its top edge to move it. Right-click to change the key or close it.
- The key is encrypted for your Windows account.
- Remove it with `install-windows.ps1 -Uninstall`.

## iPhone

Uses the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app. Copy the script from Settings, paste it into a new Scriptable script called CTRLpanel, run it once and paste the key. Then add a Scriptable widget to the Home or Lock Screen and choose that script. Set the widget's Parameter to a list name to always use that list.

iOS widgets can't hold a text box, so tapping the widget opens one. iOS also decides when a widget refreshes, usually every 15 minutes or more.

## Mac

Paste the command from Settings into Terminal. It needs macOS 11 or later and Apple's free Command Line Tools, and offers to install those if they are missing. **Control+Option+I** brings the widget forward. The pencil in the menu bar has the other options. Add `-s -- --uninstall` after `bash` to remove it.

## Anything else

Open `/widget` in a browser, paste a key and add it to the home screen.
