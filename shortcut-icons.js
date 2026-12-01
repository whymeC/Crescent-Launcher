'use strict';
// Windows only: puts the icon the user picked on the shortcuts that start Crescent
// (desktop, Start menu and taskbar). Shortcuts need a real .ico file on disk, so the chosen icon is copied
// out of the app package into the user data folder first.
// Only shortcuts that point at this exact Crescent.exe are touched, nothing else on the PC.

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const W = path.win32;

// folders that can hold a Crescent shortcut: [folder, how many sub folders deep to look]
function shortcutFolders(app) {
  const appData = app.getPath('appData');
  const pinned = W.join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned');
  return [
    [app.getPath('desktop'), 0],
    [W.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop'), 0],
    [W.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), 1],
    [W.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'), 1],
    [W.join(pinned, 'TaskBar'), 0],
    [W.join(pinned, 'StartMenu'), 0],
  ];
}

function listShortcuts(dir, depth, fsx) {
  let entries;
  try { entries = fsx.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const found = [];
  for (const e of entries) {
    const full = W.join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0) found.push(...listShortcuts(full, depth - 1, fsx)); }
    else if (/\.lnk$/i.test(e.name)) found.push(full);
  }
  return found;
}

// Returns how many shortcuts were changed. Never throws.
function applyShortcutIcons({ app, shell, id, logosDir, platform = process.platform, exe = process.execPath, fsx = fs, refresh = true }) {
  if (platform !== 'win32') return 0;
  try {
    let icon = exe; // "classic" goes back to the icon that is inside Crescent.exe
    if (id !== 'classic') {
      const dir = W.join(app.getPath('userData'), 'icons');
      fsx.mkdirSync(dir, { recursive: true });
      icon = W.join(dir, `${id}.ico`);
      fsx.writeFileSync(icon, fsx.readFileSync(path.join(logosDir, `${id}.ico`)));
    }
    const mine = W.resolve(exe).toLowerCase();
    let changed = 0;
    for (const [folder, depth] of shortcutFolders(app)) {
      for (const lnk of listShortcuts(folder, depth, fsx)) {
        try {
          const info = shell.readShortcutLink(lnk);
          if (!info || !info.target || W.resolve(info.target).toLowerCase() !== mine) continue;
          shell.writeShortcutLink(lnk, 'update', { icon, iconIndex: 0 });
          changed++;
        } catch { /* a shortcut we are not allowed to change: skip it */ }
      }
    }
    // ask Windows to redraw its cached icons so the new one shows without a restart
    if (changed && refresh) { try { execFile('ie4uinit.exe', ['-show'], { windowsHide: true }, () => {}); } catch { /* optional */ } }
    return changed;
  } catch {
    return 0;
  }
}

module.exports = { applyShortcutIcons, shortcutFolders };
