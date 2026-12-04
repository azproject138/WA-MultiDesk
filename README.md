# WA MultiDesk by AzharyDev

A Windows desktop workspace for managing multiple independent sessions of the **official WhatsApp Web** in one application.

> WA MultiDesk is an independent, unofficial desktop wrapper. It is not affiliated with, endorsed by, or sponsored by WhatsApp or Meta Platforms, Inc.

## Features

- Multiple WhatsApp Web accounts with independent persistent sessions.
- Account sidebar with pinning and account switching.
- Up to four WhatsApp Web panels visible at once.
- Local notifications from WhatsApp Web.
- Privacy Mode with configurable blur for contact names, message text, chat previews, avatars, and media.
- Local settings and session storage.

## Screenshots

Add application screenshots to `docs/screenshots/` and embed them here before publishing a public release.

## Requirements

- Windows 10/11 64-bit
- Node.js 20 or newer (Node.js 24 is suitable)
- npm

## Run from source

```bash
npm install
npm run dev
```

## Build the Windows installer

Run from the project directory in PowerShell, Command Prompt, or Git Bash:

```bash
npm install
npm run dist:win
```

The installer is generated in `release/` with the filename format:

`WA-MultiDesk-Setup-0.1.4.exe`

The installer uses a guided NSIS setup flow with a welcome page, license page, installation-location selection, progress page, and completion page. It creates Start Menu and Desktop shortcuts. The app's local account data is preserved when uninstalling.

## Local data and privacy

Account metadata, WhatsApp Web browser sessions, and application settings are stored locally under:

`%APPDATA%/wa-multidesk/`

**Do not share this folder.** It can contain session data that grants access to linked WhatsApp accounts. WhatsApp Web still communicates with Meta's services; this application does not make WhatsApp data private from WhatsApp or Meta.

The installer does not bundle account sessions or personal data. Uninstalling the app does not delete the local data folder, so reinstalling can retain existing sessions.

## Important limitations

- This is an Electron wrapper around the official WhatsApp Web website, not an official WhatsApp desktop product and not a WhatsApp Business API integration.
- WhatsApp may change its website, login flow, supported browsers, or terms at any time. Compatibility with embedded Chromium is not guaranteed.
- Notifications depend on WhatsApp Web permissions and Windows notification settings.
- Privacy Mode is a visual blur feature. It is not encryption and cannot prevent screenshots, screen recording, developer tools, or access to an unlocked Windows account.
- The app does not automate message sending, scrape chats, bypass QR linking, or circumvent WhatsApp protections.

## Development notes

- Electron main process: `electron/main.cjs`
- Preload: `electron/preload.cjs`
- Renderer: `src/`
- NSIS artwork: `build/installer-sidebar.bmp` and `build/installer-header.bmp`

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
