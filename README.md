# Wrennote

A lightweight, self-hosted, offline-first note-taking app inspired by Paperwren's quiet, playful design.

## Features
- **100% Local & Offline**: Every note, tag, and preference is saved in your browser's `IndexedDB` right on your device. No accounts, no tracking, no cloud required.
- **Minimal Supply-Chain Footprint**: Only `next`, `react`, `react-dom` (plus TypeScript types for dev). Zero third-party UI, icon, editor, or animation packages.
- **Keyboard-First Rich & Markdown Editor**:
  - Instant shortcuts: `# `, `## `, `### `, `[] `, `[x] `, `- `, `1. `, `> `, ```` ``` ````, `---`
  - Inline formatting: `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, `[links](https://...)` (`Ctrl+B`, `Ctrl+I`, `Ctrl+E`)
  - Interactive sketchy checkboxes, undo/redo (`Ctrl+Z` / `Ctrl+Shift+Z`), paper tints, and full **Raw Markdown (`MD`)** toggle.
- **Playful Touches**:
  - **Dangling Springy Tag Charms**: Pull any tag downward and let go to watch it bounce back. Click to filter notes.
  - **Autonomous Flying Wren**: A small teal wren perches on your paper sheet and buttons, occasionally flies across the workspace, and chirps when clicked (toggleable anytime).
- **Backup & Cross-Device Transfer (Windows + Android)**:
  - Export/Import full `.wrennote.json` backups, import `.md`/`.txt` files, export individual `.md` notes, or save all notes directly to a Windows folder.

## Running & Self-Hosting

```bash
npm install
npm run dev
```

To build and serve the zero-dependency static offline bundle (`out/`):

```bash
npm run build
npm start
```

### Installing offline on Windows & Android ("Add to Home Screen")
1. **Windows**: Open `http://localhost:3456` in Edge or Chrome and click **Install app** in the address bar. It caches everything via `sw.js` and opens completely offline anytime.
2. **Android**: Browsers require **HTTPS** (or `localhost`) for Service Workers to cache an app offline. To install on Android so it works with zero internet:
   - Host the static `out/` folder over HTTPS (e.g. Tailscale Serve, Caddy/Nginx on your home server, or private static hosting), **or**
   - Connect via USB/ADB (`adb reverse tcp:3456 tcp:3456`) and open `http://localhost:3456` in Android Chrome, then tap **Add to Home screen** / **Install app**.
   - Once installed once, all pages and assets are cached locally by `public/sw.js` and notes live in `IndexedDB` on your phone with zero internet needed.

## Native Installers (Android `.apk` & Windows `.exe` / `.msi`)

Prebuilt release outputs live in `dist-releases/`:
- `wrennote-v0.1.0-android.apk` — Minimal offline Android WebView shell (`com.wrennote.app`, zero network/storage permissions, release-signed, native file export/import).
- `Wrennote_0.1.0_x64-setup.exe` & `Wrennote_0.1.0_x64_en-US.msi` — Tauri v2 Windows installers (plus `wrennote-portable.exe`).

### Rebuilding Android `.apk`
```powershell
npm run build
Copy-Item "out\*" "android\app\src\main\assets" -Recurse -Force
cd android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
& "$env:USERPROFILE\.gradle\gradle-8.9\bin\gradle.bat" assembleRelease --no-daemon --max-workers=2
```
*(Keep `android/keystore/` and `android/keystore.properties` private and backed up so future `.apk` updates install cleanly over older versions.)*

### Rebuilding Windows `.exe` / `.msi`
```powershell
$env:CARGO_BUILD_JOBS = "2"
cargo tauri build -- -j 2
```
