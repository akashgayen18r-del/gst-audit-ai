# GST Audit with AI (desktop)

Return scrutiny for Indian GST: GSTR-2A/2B vs GSTR-3B (month-wise, supplier-wise and invoice-wise), GSTR-1 vs GSTR-3B, Purchase Register vs GSTR-3B, blocked ITC under Section 17(5), gross profit against the business profile, and a discrepancy report with the section violated, interest and penalty. Exports an Excel audit workbook.

## Install

| Computer | File | How |
|---|---|---|
| Windows 10/11 | `GST-Audit-AI-1.0.0-portable.exe` | Double-click. No installation needed. Windows SmartScreen may say "Windows protected your PC": click **More info → Run anyway** (the app is not code-signed yet). |
| Windows (installer) | `GST-Audit-AI-1.0.0-setup.exe` | Built by the GitHub workflow below. Installs to the Start menu with a desktop shortcut. |
| Linux | `GST-Audit-AI-1.0.0-x86_64.AppImage` | `chmod +x` the file, then double-click or run it. |
| macOS | `GST-Audit-AI-1.0.0-*.dmg` | Built by the GitHub workflow on a Mac. Unsigned: right-click the app → **Open** the first time. |

## AI features

AI review of blocked ITC, reading financial statements and drafting audit observations call Claude (`claude-opus-5-5`) through the official Anthropic SDK. Everything else works offline.

Open **Data → AI settings (Claude)**, paste an API key from the Claude Console (console.anthropic.com → API keys) and click **Save and test**. The key is stored on that computer only, encrypted with the operating system's key store where available. If the Anthropic CLI is installed and signed in (`ant auth login`), or `ANTHROPIC_API_KEY` is set, the app uses that without a saved key. API usage is billed to that Console account.

What is sent to Claude: item descriptions, HSN and supplier names (blocked-ITC review), the text or page images of financial statements you drop in, and the computed figures (audit observations). Returns data and amounts otherwise stay on the computer.

## Where data is kept

All loaded data is kept in the app's own storage on that computer (`%APPDATA%\GST Audit with AI` on Windows, `~/Library/Application Support/GST Audit with AI` on macOS, `~/.config/GST Audit with AI` on Linux). Use **Export audit workbook** to keep a copy of each client's results.

## Build from source

```
npm ci
npm start              # run the app
npm run dist:win       # Windows installer + portable (on Windows)
npm run dist:mac       # macOS dmg (on a Mac)
npm run dist:linux     # Linux AppImage
```

`src/page.html` is the same page as the web version. `scripts/build-page.js` turns it into `app/index.html` with local copies of SheetJS, pdf.js and the fonts, so the app needs no internet except for AI. `main.js` holds the window, the key store and the Claude API calls; `preload.js` exposes only those calls to the page.

The GitHub workflow in `.github/workflows/build.yml` builds the Windows installer, the macOS dmg and the Linux AppImage on GitHub's machines: push this folder to a GitHub repository, open **Actions → Build installers → Run workflow**, and download the files from the finished run.
