# Garagem Ham Burger POS — Windows Desktop Installation & Packaging Guide

## 1. Deliverables & File Locations

- **Windows Setup Installer (`Setup.exe`):**
  `c:\Users\khan computers\video ai Ali\pizza-cafe\release\Garagem-Ham-Burger-POS-Setup-2.0.0.exe`
- **Portable / Unpacked Desktop App Executable:**
  `c:\Users\khan computers\video ai Ali\pizza-cafe\release\win-unpacked\Garagem Ham Burger POS.exe`
- **Desktop Packaging Configuration & Entry Files:**
  - Root Electron & `electron-builder` config: `pizza-cafe/package.json`
  - Electron main process & embedded Express server: `pizza-cafe/desktop/main.cjs`
  - Isolated IPC preload bridge (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`): `pizza-cafe/desktop/preload.cjs`
  - Single-pass NSIS wizard script (Welcome page, folder chooser, shortcuts, uninstaller): `pizza-cafe/desktop/build/installer.nsi`
  - Multi-resolution Windows app icon: `pizza-cafe/desktop/build/icon.ico` & `pizza-cafe/desktop/build/icon.png`
  - Desktop/Server path resolver: `pizza-cafe/backend/src/config/paths.js`

---

## 2. How to Install & Launch (End Users)

### Standard Windows 10 / Windows 11 Installation
1. Double-click **`Garagem-Ham-Burger-POS-Setup-2.0.0.exe`**.
2. Follow the installation wizard:
   - **Welcome screen** showing **Garagem Ham Burger POS**.
   - **Install Mode / Folder Selection:** Choose per-user (`%LocalAppData%\Programs\Garagem Ham Burger POS`, no administrator elevation needed) or another custom directory.
   - **Progress & Finish screen:** Keep **Run Garagem Ham Burger POS** checked and click **Finish**.
3. After installation:
   - A **Desktop shortcut** (`Garagem Ham Burger POS`) and **Start Menu shortcut** are created automatically.
   - Double-click the Desktop shortcut anytime to launch the app directly (no terminal window or `npm start` required).

### Note on Windows 11 Smart App Control & Code Signing
- The generated binaries (`Setup.exe` and `Garagem Ham Burger POS.exe`) are currently **unsigned (`SignatureStatus: NotSigned`)** because no commercial EV/OV code-signing certificate or Microsoft Trusted Signing profile is attached.
- On Windows 11 PCs where **Smart App Control** is in Enforcement Mode (`VerifiedAndReputablePolicyState = 1`), Windows blocks executing newly generated unsigned NSIS installers (`Setup.exe`) unless signed with a trusted Authenticode certificate.
- To ship publicly or across Smart App Control-enforced PCs without security prompts, attach `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` (Authenticode `.pfx`) or Microsoft Azure Trusted Signing credentials before running `npm run build:win`, then remove `"signExecutable": false` from `pizza-cafe/package.json`.
- If Desktop shortcuts do not appear visually on Windows, verify **Right-click Desktop -> View -> Show desktop icons** (`HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\HideIcons = 0`).

---

## 3. Database Storage, Backups & Uninstall Behavior

- All writable data is stored **outside** the installed application folder at:
  `%APPDATA%\Garagem Ham Burger POS\`
  - Database: `%APPDATA%\Garagem Ham Burger POS\data\pizza_cafe_db.json`
  - Backups & Media Bundles: `%APPDATA%\Garagem Ham Burger POS\backups\`
  - Custom Logo / Product / Menu Gallery uploads: `%APPDATA%\Garagem Ham Burger POS\public\uploads\`
  - Startup & Runtime Logs: `%APPDATA%\Garagem Ham Burger POS\logs\desktop.log`
- **First-Run Live Data Preservation:** On first launch when `%APPDATA%\Garagem Ham Burger POS\data\pizza_cafe_db.json` does not yet exist, `ensureSeedDatabaseCopied()` checks `%LOCALAPPDATA%\Programs\GaragemPizzaCafe\backend\data\pizza_cafe_db.json` first and then the bundled seed database, preserving existing orders, customers, products, and staff accounts.
- **Uninstalling:** Running the Windows uninstaller (`Uninstall Garagem Ham Burger POS.exe` or Windows Settings -> Apps) removes the installed program files and shortcuts while **`deleteAppDataOnUninstall: false`** keeps `%APPDATA%\Garagem Ham Burger POS\` intact so sales, customer khata, and product records are not deleted.

---

## 4. Architecture & Runtime Highlights

- **Embedded Backend Startup & Shutdown:** Opening the desktop app starts Express inside Electron (`desktop/main.cjs`), binds `0.0.0.0` starting on port `5000` (auto-falling back across `5001–5025` if port `5000` is already in use), and shuts down the HTTP server cleanly on `before-quit` when the window closes.
- **Single-Instance Protection:** `app.requestSingleInstanceLock()` prevents duplicate app windows or port collisions when clicking the icon twice, focusing the existing window instead.
- **Offline & Password Compatibility:** Legacy HMAC-SHA256 user password hashes and standard `bcryptjs` hashes are both verified seamlessly via `backend/src/utils/password.js`.

---

## 5. Build & Test Commands (Developers)

Run inside `pizza-cafe\`:

```powershell
# 1. Run backend & integration test suites
npm test

# 2. Build unpacked Windows directory (release\win-unpacked)
npm run pack:win

# 3. Build Windows NSIS Setup installer (release\Garagem-Ham-Burger-POS-Setup-2.0.0.exe)
npm run build:win
```
