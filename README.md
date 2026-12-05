# Control Centre for Windows

A fast, minimal control panel that lives on the edge of your screen. Hover the small tab to see the time and what is playing, scroll to pull the panel open, and get quick settings, per-app volume, live system stats, your clipboard, search and more in one place.

> Not affiliated with or endorsed by Microsoft. Windows is a trademark of Microsoft.

<!-- Add screenshots here: the closed tab, the Controls tab, Stats with a hover card open, the Volume tab, and the Shelf. -->

## Features

- **Taskbar with previews**: your open apps with their real icons. Hover an app with several windows to see a live preview of each.
- **Controls**: Wi-Fi, Bluetooth, dark mode, night light and audio mute tiles that change the real settings. Master volume, a brightness slider on laptops, a media player with album art, and a taskbar of your open apps with their real icons.
- **Volume**: Large per-app sliders (like the Windows mixer), your output devices and microphones by name, and microphone volume and mute.
- **Stats**: Live CPU, GPU, memory, network and battery, plus every drive and how full it is. Hover any card to see what is using that resource.
- **Today**: Clock, week and month calendar, weather and forecast for your location, a to-do list, and notifications you can clear one at a time.
- **Shelf**: Everything you copy (text, images, files), your recent downloads, and a place to drop files for a minute. Drag items straight out into other apps.
- **Search**: Every installed app (including Store apps), Windows settings pages and the web. Pin favorites and see your recent apps.
- **Power and Windows settings**: Sleep, restart, shut down and more, power modes on laptops, quick access to Windows settings, and accessibility tools (Narrator, Magnifier, On-screen keyboard, Live captions, High contrast, Sticky keys, Mono audio).
- **Make it yours**: Put the panel on any edge and any alignment, pick an accent color, dark or light panel, corner shape and opacity, and turn animations on or off.
- **Light on resources**: Background work only runs while the panel is open, and it uses a single helper process instead of many.

## Install

1. Download **Control-Centre-Setup-x.y.z.exe** from the [Releases](../../releases) page.
2. Run it. Windows SmartScreen may say "Windows protected your PC" because the app is not code-signed yet. Click **More info**, then **Run anyway**.
3. It installs for your account only (no admin needed) and starts right away.

To remove it, use **Settings > Apps > Installed apps**.

## Using it

| Do this | To get this |
| --- | --- |
| Hover the tab | Now playing, or time, date and weather |
| Scroll up on the tab (bottom edge) | Open the panel |
| Press the **Windows key** | Open straight to Search (switch back to Start from the pen icon) |
| Press **Ctrl+Alt+Space** | Open or close the panel from anywhere |
| Right-click the tab | Show desktop, File Explorer, Task Manager and more |
| Drag a taskbar icon | Rearrange the taskbar |
| Middle-click or Shift+click a taskbar icon | Open a new window of that app |
| Type a sum, path, website or command in Search | Calculate, open it, or run it |
| Press **Ctrl+Alt+Shift+E** | Open File Explorer (emergency shortcut) |
| Press **Ctrl+Alt+Shift+R** | Restart Control Centre (emergency shortcut) |
| Click the pen | Customize the look and position |
| Click the lock | Keep the panel open |
| Click the power icon | Power options |
| Drag a file toward the tab | Opens the Shelf so you can drop it |
| Tray icon | Toggle, start with Windows, quit |

Tip: set the Windows taskbar to auto-hide so the panel sits on the true screen edge.

## Requirements

- Windows 10 or Windows 11, 64-bit.
- Some features depend on your hardware or Windows version:
  - Brightness works on laptop screens only, not external monitors.
  - Live captions needs a recent Windows 11 build.
  - CPU temperature often shows "n/a" because Windows hides it from regular apps.

## Privacy

- Your clipboard history stays in memory only. It is cleared when you quit, and anything a password manager marks as private is skipped.
- Pinned apps, recent apps and your look settings are saved on your PC only.
- Weather uses two online services: your approximate location comes from your IP address ([ipwho.is](https://ipwho.is)) and the forecast from [Open-Meteo](https://open-meteo.com). Those services can see your IP address. Nothing else is sent anywhere.
- There is no account, tracking or analytics.

## Troubleshooting

- **A feature does nothing** (volume tab, accessibility toggles, tiles): the app keeps a log at `%APPDATA%\Control Centre\host.log`. Include it when you report a problem.
- **Games**: Control Centre hides itself while a full-screen game or app is in front, and the Windows key goes to Windows as normal. You can change this under the pen icon.
- **Clicks near the tab don't go through, or the tab doesn't respond**: switch **Mouse handling** to **Compatibility** under the pen icon.
- **SmartScreen warning**: expected for unsigned apps. Choose **More info**, then **Run anyway**.
- **Can't find the panel**: use the tray icon, or press Ctrl+Alt+Space.

## Build from source

You need Node.js 20 or newer.

```
npm install
npm start          # run it
npm run dist       # build the installer into dist/
```

A GitHub Actions workflow (`.github/workflows/build.yml`) builds the installer on Windows. Push a tag like `v0.3.2`, or run it from the Actions tab, and the `.exe` is attached to the release.

## Roadmap

- Become an optional Windows shell, which unlocks real system tray icons.
- Real file search.
- Code-signed installer and automatic updates.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

Add a license before sharing widely (MIT is a common, permissive choice).
