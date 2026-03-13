# Conduit

![License](https://img.shields.io/github/license/Mocha-py/conduit)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)
![Electron](https://img.shields.io/badge/electron-34-47848F?logo=electron&logoColor=white)
![JavaScript](https://img.shields.io/badge/javascript-ES2022-F7DF1E?logo=javascript&logoColor=black)
![Node](https://img.shields.io/badge/node-18+-339933?logo=node.js&logoColor=white)
![SSH2](https://img.shields.io/badge/ssh2-1.17-4A90D9)
![xterm.js](https://img.shields.io/badge/xterm.js-5.3-green)
![Release](https://img.shields.io/github/v/release/Mocha-py/conduit?include_prereleases)

A modern SSH and SFTP client built with Electron. Connect to remote servers, manage files with drag-and-drop, and run terminal sessions — all in one clean interface.

## Features

- **SSH Terminal** — full terminal sessions with xterm.js
- **SFTP File Browser** — dual-pane local/remote file manager
- **Drag and Drop** — drag files between local and remote, or use right-click context menus
- **Secure Credential Storage** — passwords stored in your OS keychain (Windows Credential Manager, macOS Keychain, Linux Secret Service) via keytar — never written to disk in plain text
- **Multiple Tabs** — up to 5 simultaneous sessions
- **Saved Connections** — connections persist between sessions

## Installation

### Download

Head to the [Releases](https://github.com/Mocha-py/conduit/releases) page and download the latest version for your platform.

> **Note for Windows users:** Windows may show a SmartScreen warning since the app is unsigned. Click "More info" → "Run anyway" to proceed. This is normal for open source apps without a paid code signing certificate.

> **Note for macOS users:** You may see a Gatekeeper warning. Right-click the app and select "Open" to bypass it on first launch.

### Run from Source

Requires [Node.js](https://nodejs.org) v18 or later.

```bash
git clone https://github.com/Mocha-py/conduit.git
cd conduit
npm install
npx electron-rebuild -f -w keytar
npm start
```

## Building

```bash
npm run build
```

Output will be in the `dist/` folder.

## Security

- Passwords are stored in your operating system's native credential store via [keytar](https://github.com/atom/node-keytar) and are never written to disk in plain text
- Connection metadata (host, port, username) is stored locally in an electron-store config file
- This app uses `nodeIntegration: true` which is required for SSH/SFTP functionality — only add connections to servers you trust

## Tech Stack

- [Electron](https://electronjs.org)
- [ssh2](https://github.com/mscdex/ssh2)
- [xterm.js](https://xtermjs.org)
- [electron-store](https://github.com/sindresorhus/electron-store)
- [keytar](https://github.com/atom/node-keytar)

## License

MIT © [mochaweb.co.uk](https://mochaweb.co.uk)