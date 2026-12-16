# LinkDrop Desktop

A small Windows desktop URL helper built with Electron, React and TypeScript.

## Design goals
- Plain, familiar desktop interface
- One input and one primary action
- No accounts, ads, dashboards or unnecessary decoration
- Clear result and copy action

## Current resolver scope
- Standard redirect resolution for selected URL shorteners (including bit.ly, tinyurl, t.co, is.gd and others)
- Linkvertise and a small number of similar ad/task-link domains are recognized, but are not represented as supported bypass integrations unless a permitted, verified integration is implemented.
- CAPTCHA, sign-in, payment and other access checks are not bypassed.

## Requirements
- Node.js 20+

## Run locally
```bash
npm install
npm run dev
```

## Typecheck
```bash
npm run typecheck
```

## Build Windows installer
```bash
npm run build
```

The Windows NSIS installer is written to `dist/` by electron-builder. The project also includes a Windows GitHub Actions workflow so the installer can be built on a Windows runner if development is happening on another operating system.


## Build on Windows with GitHub Actions
1. Create a GitHub repository and upload this project folder.
2. Open the repository's **Actions** tab.
3. Select **Build Windows installer** and click **Run workflow**.
4. When the run finishes, open its summary and download the `LinkDrop-Windows-Installer` artifact.
5. The artifact contains the Windows `.exe` installer.

The installer is not included in this source archive; it must be produced by the Windows build workflow.
