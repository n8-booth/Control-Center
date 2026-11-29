# Control Centre for Windows

A bottom-edge panel for Windows: quick settings, volume and brightness, live stats, running apps, power options and more.

## Install (for users)
1. Download **Control-Centre-Setup-x.y.z.exe** from the Releases page.
2. Run it. Windows may show a blue "Windows protected your PC" box because the app is not code-signed yet. Click **More info**, then **Run anyway**.
3. It installs for your user only (no admin needed) and starts automatically.

Open the panel by hovering the notch at the bottom centre, scrolling up on it, or pressing **Ctrl+Alt+Space**. The tray icon has Quit and "Start with Windows". Uninstall from Settings > Apps.

Tip: set the Windows taskbar to auto-hide so the panel sits on the true bottom edge.

## Publish a release (for you)
1. Create a GitHub repository and upload this folder.
2. Tag a version: `git tag v0.1.0` then `git push origin v0.1.0`. (Or Actions tab > Build installer > Run workflow.)
3. GitHub builds the installer on a Windows machine and attaches it to a new Release. Share that link.

## Build locally
`npm install` then `npm run dist`. The installer is created in `dist/`. Use `npm start` to run without installing.
